import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  buildOrganizationJsonLd,
  buildWebsiteJsonLd,
} from "./jsonld-core.ts";
import { localizedPath, resolvePage } from "./resolve.ts";
import type { ResolveContext, RouteDefinition, SeoConfig } from "./types.ts";

const config: SeoConfig = {
  schema_version: 1,
  site: {
    name: "Studio",
    default_title: "Studio",
    description: "Site description",
    logo: "/logo.png",
    same_as: ["https://example.com/studio"],
    locales: { "zh-CN": { name: "工作室", description: "站点描述" } },
  },
  indexing: "index",
  ai: { search: true, ai_input: true, ai_train: false, llms_txt: false },
  route_overrides: {},
};

const ctx = (overrides: Partial<ResolveContext> = {}): ResolveContext => ({
  config,
  languages: ["en", "zh-CN"],
  fallbackLanguage: "en",
  environment: "production",
  origin: "https://studio.example",
  ...overrides,
});

test("website url equals the page canonical, trailing slash included", () => {
  const route: RouteDefinition = { id: "home", path: "/", access: "public", indexing: "index" };
  const page = resolvePage(ctx(), route, "zh-CN", {}, { title: "首页", description: "d" });
  const site = buildWebsiteJsonLd(ctx(), "zh-CN");
  assert.equal(site?.url, page.canonical_url);
  assert.equal(site?.url, `https://studio.example${localizedPath("zh-CN", "/")}`);
});

test("website and organization use the localized site name", () => {
  assert.equal(buildWebsiteJsonLd(ctx(), "zh-CN")?.name, "工作室");
  assert.equal(buildOrganizationJsonLd(ctx(), "zh-CN")?.name, "工作室");
  assert.equal(buildOrganizationJsonLd(ctx(), "en")?.name, "Studio");
});

test("organization without a language keeps the site-wide name", () => {
  assert.equal(buildOrganizationJsonLd(ctx())?.name, "Studio");
});

test("organization carries an absolute logo and sameAs", () => {
  const org = buildOrganizationJsonLd(ctx(), "en");
  assert.equal(org?.logo, "https://studio.example/logo.png");
  assert.deepEqual(org?.sameAs, ["https://example.com/studio"]);
});

test("builders return null without a known origin", () => {
  const noOrigin = ctx({ origin: null });
  assert.equal(buildWebsiteJsonLd(noOrigin, "en"), null);
  assert.equal(buildOrganizationJsonLd(noOrigin, "en"), null);
  assert.equal(buildBreadcrumbJsonLd(noOrigin, [{ name: "a", path: "/a/" }, { name: "b", path: "/b/" }]), null);
  assert.equal(
    buildArticleJsonLd(noOrigin, { headline: "h", path: "/p/", datePublished: "2026-01-01", authorName: "A" }),
    null,
  );
});

test("breadcrumb needs two levels and uses absolute item urls", () => {
  assert.equal(buildBreadcrumbJsonLd(ctx(), [{ name: "Home", path: "/en/" }]), null);
  const crumbs = buildBreadcrumbJsonLd(ctx(), [
    { name: "Home", path: "/en/" },
    { name: "About", path: "/en/about/" },
  ]);
  const list = crumbs?.itemListElement as Array<{ position: number; item: string }>;
  assert.deepEqual(
    list.map((entry) => [entry.position, entry.item]),
    [
      [1, "https://studio.example/en/"],
      [2, "https://studio.example/en/about/"],
    ],
  );
});

test("article defaults dateModified and resolves a relative image", () => {
  const article = buildArticleJsonLd(ctx(), {
    headline: "Post",
    path: "/en/blog/post/",
    datePublished: "2026-02-03",
    authorName: "Ada",
    image: "/img/cover.png",
  });
  assert.equal(article?.dateModified, "2026-02-03");
  assert.equal(article?.mainEntityOfPage, "https://studio.example/en/blog/post/");
  assert.equal(article?.image, "https://studio.example/img/cover.png");
});
