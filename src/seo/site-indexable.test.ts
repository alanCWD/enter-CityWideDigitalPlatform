import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultPageRobots, siteIndexable } from "./site-indexable.ts";
import type { ResolveContext, SeoConfig } from "./types.ts";

const config: SeoConfig = {
  schema_version: 1,
  site: {
    name: "Studio",
    default_title: "Studio",
    title_template: "%s | Studio",
    description: "Site description",
    default_social_image: "/og.png",
  },
  indexing: "index",
  ai: { search: true, ai_input: true, ai_train: false, llms_txt: false },
  route_overrides: {},
};

const ctx = (overrides: Partial<ResolveContext> = {}): ResolveContext => ({
  config,
  languages: ["en"],
  fallbackLanguage: "en",
  environment: "production",
  origin: "https://studio.example",
  ...overrides,
});

const publicPolicy = {
  schema_version: 1 as const,
  deployment: "static" as const,
  visibility: "public" as const,
  seo: true,
  reason: "public marketing site",
  routes: [{ path: "/", rendering: "ssg" as const, seo: true, access: "public" as const, freshness: { mode: "build" as const }, reason: "home" }],
};

test("a public production page is indexable by default", () => {
  assert.equal(siteIndexable(ctx()), true);
  assert.deepEqual(defaultPageRobots(ctx()), { index: true, follow: true });
});

test("non-production builds stay out of search", () => {
  for (const environment of ["preview", "development"] as const) {
    assert.equal(defaultPageRobots(ctx({ environment })).index, false, environment);
  }
});

test("an unknown origin keeps the site out of search", () => {
  assert.equal(defaultPageRobots(ctx({ origin: null })).index, false);
});

test("seo.config.json indexing: noindex wins over the page default", () => {
  const noindex = ctx({ config: { ...config, indexing: "noindex" } });
  assert.equal(defaultPageRobots(noindex).index, false);
});

test("a private or SEO-disabled render policy wins over the page default", () => {
  const privatePolicy = { ...publicPolicy, visibility: "private" as const, seo: false, routes: [{ ...publicPolicy.routes[0], seo: false, access: "authenticated" as const }] };
  assert.equal(defaultPageRobots(ctx({ renderPolicy: privatePolicy })).index, false);
  assert.equal(defaultPageRobots(ctx({ renderPolicy: { ...publicPolicy, seo: false } })).index, false);
  assert.equal(defaultPageRobots(ctx({ renderPolicy: publicPolicy })).index, true);
});
