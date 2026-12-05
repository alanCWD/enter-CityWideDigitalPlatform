import assert from "node:assert/strict";
import { test } from "node:test";
import { breadcrumbPaths, fillPath, localizedPath, normalizeOrigin, openGraphLocale, resolveAlternates, resolvePage, socialImageSize } from "./resolve.ts";
import type { ResolveContext, RouteDefinition, SeoConfig } from "./types.ts";

const config: SeoConfig = {
  schema_version: 1,
  site: {
    name: "Studio",
    default_title: "Studio",
    title_template: "%s | Studio",
    description: "Site description",
    default_social_image: "/og.png",
    locales: { "zh-CN": { name: "工作室", title_template: "%s｜工作室", description: "站点描述" } },
  },
  indexing: "index",
  ai: { search: true, ai_input: true, ai_train: false, llms_txt: false },
  route_overrides: {
    about: { en: { title: "About us", indexing: "inherit" }, "zh-CN": { indexing: "noindex" } },
  },
};

const ctx = (overrides: Partial<ResolveContext> = {}): ResolveContext => ({
  config,
  languages: ["en", "zh-CN"],
  fallbackLanguage: "en",
  environment: "production",
  origin: "https://studio.example",
  ...overrides,
});

const about: RouteDefinition = { id: "about", path: "/about" };
const post: RouteDefinition = { id: "post", path: "/blog/[slug]" };

test("override beats page default beats site default", () => {
  const page = resolvePage(ctx(), about, "en", {}, { title: "About", description: "Who we are" });
  assert.equal(page.page_title, "About us");
  assert.equal(page.title, "About us | Studio");
  assert.equal(page.description, "Who we are");
  assert.equal(page.social_image, "/og.png");
  assert.deepEqual(
    page.source_refs.map((ref) => [ref.field, ref.source]),
    [
      ["title", "route_override"],
      ["description", "page_default"],
      ["social_image", "site_default"],
      ["indexing", "site_default"],
    ],
  );
});

test("localized site identity applies per locale", () => {
  const page = resolvePage(ctx(), { id: "home", path: "/" }, "zh-CN", {}, { title: "首页" });
  assert.equal(page.title, "首页｜工作室");
  assert.equal(page.description, "站点描述");
  assert.equal(page.path, "/zh-CN/");
});

test("indexing only tightens", () => {
  assert.equal(resolvePage(ctx(), about, "en").indexing, "index");
  assert.deepEqual(resolvePage(ctx(), about, "zh-CN").indexing_reasons, ["override:noindex"]);
  assert.deepEqual(resolvePage(ctx({ environment: "preview" }), about, "en").indexing_reasons, ["environment:preview"]);
  assert.deepEqual(resolvePage(ctx({ origin: null }), about, "en").indexing_reasons, ["origin:unknown"]);
  const restricted = resolvePage(ctx(), { id: "about", path: "/about", access: "restricted" }, "en");
  assert.equal(restricted.indexing, "noindex");
});

test("explicit page indexing overrides a public route default for that locale only", () => {
  const configured = { ...config, route_overrides: { about: { en: { indexing: "index" as const } } } };
  const route: RouteDefinition = { ...about, indexing: "noindex" };
  const page = resolvePage(ctx({ config: configured }), route, "en");
  assert.equal(page.indexing, "index");
  assert.deepEqual(page.indexing_reasons, []);
  assert.equal(page.alternates.en, "https://studio.example/en/about/");
  assert.equal(page.alternates["zh-CN"], undefined);
  assert.equal(resolvePage(ctx({ config: configured }), route, "zh-CN").indexing, "noindex");
  for (const override of [undefined, { indexing: "inherit" as const }, { indexing: "noindex" as const }]) {
    const inherited = { ...configured, route_overrides: { about: { en: override ?? {} } } };
    assert.equal(resolvePage(ctx({ config: inherited }), route, "en").indexing, "noindex");
  }
  assert.equal(resolvePage(ctx({ config: configured }), { ...route, access: "restricted" }, "en").indexing, "noindex");
  assert.equal(resolvePage(ctx({ config: { ...configured, indexing: "noindex" } }), route, "en").indexing, "noindex");
  assert.equal(resolvePage(ctx({ config: configured, environment: "preview" }), route, "en").indexing, "noindex");
  assert.equal(resolvePage(ctx({ config: configured, origin: null }), route, "en").indexing, "noindex");
  const renderPolicy: NonNullable<ResolveContext["renderPolicy"]> = {
    schema_version: 1, deployment: "server", visibility: "mixed", seo: true, reason: "Private page",
    routes: [{ path: "/en/about/", rendering: "ssr", seo: false, access: "authenticated", freshness: { mode: "request" }, reason: "Private page" }],
  };
  assert.equal(resolvePage(ctx({ config: configured, renderPolicy }), route, "en").indexing, "noindex");
});

test("render policy only tightens page indexing and sitemap eligibility", () => {
  const renderPolicy: NonNullable<ResolveContext["renderPolicy"]> = {
    schema_version: 1, deployment: "server", visibility: "mixed", seo: true, reason: "Public pages with private account data.",
    routes: [{ path: "/en/about/", rendering: "ssr", seo: false, access: "authenticated", freshness: { mode: "request" }, reason: "Private request-time page." }],
  };
  const restricted = resolvePage(ctx({ renderPolicy }), about, "en");
  assert.equal(restricted.indexing, "noindex");
  assert(restricted.indexing_reasons.includes("render-policy:noindex"));
  const publicPolicy = { ...renderPolicy, routes: [{ ...renderPolicy.routes[0], access: "public" as const, seo: true }] };
  assert.equal(resolvePage(ctx({ renderPolicy: publicPolicy }), about, "en").indexing, "index");
  assert.equal(resolvePage(ctx({ environment: "preview", renderPolicy: publicPolicy }), about, "en").indexing, "noindex");
  assert.equal(resolvePage(ctx({ renderPolicy: publicPolicy }), about, "zh-CN").indexing, "noindex", "unlisted locale is not implicitly public");
});

test("canonical, hreflang and x-default use the site origin", () => {
  const page = resolvePage(ctx(), post, "zh-CN", { slug: "hello world" });
  assert.equal(page.canonical_url, "https://studio.example/zh-CN/blog/hello%20world/");
  assert.deepEqual(page.alternates, {
    en: "https://studio.example/en/blog/hello%20world/",
    "zh-CN": "https://studio.example/zh-CN/blog/hello%20world/",
    "x-default": "https://studio.example/en/blog/hello%20world/",
  });
  assert.deepEqual(resolvePage(ctx({ origin: null }), post, "en", { slug: "a" }).alternates, {});
});

test("single-language root sites use real content URLs and emit no language alternates", () => {
  const context = ctx({ defaultLocaleAtRoot: true, languages: ["zh-CN"], fallbackLanguage: "zh-CN" });
  const page = resolvePage(context, { id: "home", path: "/" }, "zh-CN");
  assert.equal(page.canonical_url, "https://studio.example/");
  assert.equal(page.locale, "zh-CN");
  assert.equal(page.indexing, "index");
  assert.deepEqual(page.alternates, {});
  assert.equal(resolvePage(context, post, "zh-CN", { slug: "a" }).canonical_url, "https://studio.example/blog/a/");
  assert.equal(resolvePage({ ...context, environment: "preview" }, post, "zh-CN", { slug: "a" }).indexing, "noindex");
});

test("opt-in languages do not move the default locale out of the root", () => {
  const context = ctx({ defaultLocaleAtRoot: true });
  const home: RouteDefinition = { id: "home", path: "/" };
  for (const lang of context.languages) {
    assert.deepEqual(resolvePage(context, home, lang).alternates, {
      en: "https://studio.example/",
      "zh-CN": "https://studio.example/zh-CN/",
      "x-default": "https://studio.example/",
    });
  }
  const config = { ...context.config, route_overrides: { home: { en: { indexing: "noindex" as const } } } };
  assert.deepEqual(resolvePage({ ...context, config }, home, "zh-CN").alternates, { "zh-CN": "https://studio.example/zh-CN/" });
});

test("the home route's x-default is the language entry page", () => {
  const home: RouteDefinition = { id: "home", path: "/" };
  const page = resolvePage(ctx(), home, "zh-CN", {});
  assert.deepEqual(page.alternates, {
    en: "https://studio.example/en/",
    "zh-CN": "https://studio.example/zh-CN/",
    "x-default": "https://studio.example/",
  });
});

test("the language entry and localized homes share only indexable hreflang destinations", () => {
  const home: RouteDefinition = { id: "landing", path: "/" };
  const context = ctx({
    config: { ...config, route_overrides: { landing: { "zh-CN": { indexing: "noindex" } } } },
  });
  const english = { en: "https://studio.example/en/" };
  const entry = { ...english, "x-default": "https://studio.example/" };
  assert.deepEqual(resolveAlternates(context, home, "/"), entry);
  assert.deepEqual(resolvePage(context, home, "en").alternates, entry);

  const onlyEnglish = { ...context, renderPolicy: {
    schema_version: 1, deployment: "static", visibility: "public", seo: true, reason: "English landing",
    routes: [{ path: "/en/", rendering: "ssg", seo: true, access: "public", freshness: { mode: "build" }, reason: "Static content" }],
  } } satisfies ResolveContext;
  assert.deepEqual(resolveAlternates(onlyEnglish, home, "/"), english);
  assert.deepEqual(resolvePage(onlyEnglish, home, "en").alternates, english);
  assert.deepEqual(resolveAlternates({ ...context, environment: "preview" }, home, "/"), {});
});

test("dynamic routes do not take per-page text overrides", () => {
  const withOverride = { ...config, route_overrides: { post: { en: { title: "Same for all" } } } };
  const page = resolvePage(ctx({ config: withOverride }), post, "en", { slug: "a" }, { title: "Post A" });
  assert.equal(page.page_title, "Post A");
});

test("fillPath handles optional catch-alls and rejects malformed patterns", () => {
  assert.equal(fillPath("/docs/[[...slug]]", {}), "/docs");
  assert.equal(fillPath("/docs/[[...slug]]", { slug: "" }), "/docs");
  assert.equal(fillPath("/docs/[[...slug]]/", {}), "/docs/");
  assert.equal(fillPath("/[[...slug]]", {}), "/");
  assert.equal(fillPath("/docs/[[...slug]]", { slug: "guide/first steps" }), "/docs/guide/first%20steps");
  assert.equal(fillPath("/docs/[...slug]", { slug: "a/b" }), "/docs/a/b");
  assert.throws(() => fillPath("/docs/[...slug]", {}), /Missing route param "slug"/);
  assert.equal(fillPath("/shop/[category]/[id]", { category: "tea", id: "7" }), "/shop/tea/7");
  for (const pattern of ["/docs/[[slug]]", "/docs/[[...slug]", "/docs/[...slug]]", "/docs/[slug", "/docs/slug]", "/docs/[]", "/docs/[...]", "/docs/[[...]]", "/docs/x-[slug]", "/docs/[[...slug]]/more", "/docs/[...slug]/more"]) {
    assert.throws(() => fillPath(pattern, { slug: "a" }), /Malformed route pattern/, pattern);
  }
  const page = resolvePage(ctx(), { id: "docs", path: "/docs/[[...slug]]" }, "en");
  assert.equal(page.path, "/en/docs/");
  assert.equal(page.canonical_url, "https://studio.example/en/docs/");
});

test("Open Graph locales are language_TERRITORY, also for script subtags", () => {
  assert.equal(openGraphLocale("en"), "en_US");
  assert.equal(openGraphLocale("zh-CN"), "zh_CN");
  assert.equal(openGraphLocale("pt-BR"), "pt_BR");
  assert.equal(openGraphLocale("xx"), "xx_XX");
  assert.equal(openGraphLocale("zh-Hans"), "zh_CN");
  assert.equal(openGraphLocale("zh-Hant"), "zh_TW");
  assert.equal(openGraphLocale("zh-Hant-HK"), "zh_HK");
  assert.equal(openGraphLocale("sr-Latn"), "sr_SR");
});

test("path helpers", () => {
  assert.equal(fillPath("/blog/[slug]", { slug: "a/b" }), "/blog/a/b");
  assert.throws(() => fillPath("/blog/[slug]", {}), /Missing route param "slug"/);
  assert.equal(localizedPath("en", "/"), "/en/");
  assert.equal(localizedPath("en", "/about/"), "/en/about/");
  assert.deepEqual(breadcrumbPaths("/en/blog/a/"), ["/", "/en/", "/en/blog/", "/en/blog/a/"]);
  assert.equal(normalizeOrigin("studio.example/path"), "https://studio.example");
  assert.equal(normalizeOrigin("ftp://x"), null);
  assert.equal(normalizeOrigin(""), null);
});

test("the share image size is emitted only for the site default image", () => {
  const sized: SeoConfig = {
    ...config,
    site: { ...config.site, default_social_image_size: { width: 1200, height: 630 } },
  };
  assert.deepEqual(socialImageSize(sized, "/og.png"), { width: 1200, height: 630 });
  assert.equal(socialImageSize(sized, "/other.png"), undefined, "a page image has unknown dimensions");
  assert.equal(socialImageSize(sized, null), undefined);
  assert.equal(socialImageSize(config, "/og.png"), undefined, "no configured size, no hint");
});


test("alternate URLs obey each locale's public policy", () => {
  const renderPolicy: NonNullable<ResolveContext["renderPolicy"]> = { schema_version: 1, deployment: "server", visibility: "mixed", seo: true, reason: "English public", routes: [{ path: "/en/about/", rendering: "ssr", seo: true, access: "public", freshness: { mode: "request" }, reason: "English public" }] };
  const page = resolvePage(ctx({ renderPolicy }), about, "en");
  assert.deepEqual(page.alternates, { en: "https://studio.example/en/about/", "x-default": "https://studio.example/en/about/" });
});
