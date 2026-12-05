import assert from "node:assert/strict";
import test from "node:test";
import { mayHavePublicPaths } from "./public-route-policy.ts";
import type { ResolveContext } from "./types.ts";

const rule = (path: string, seo = true) => ({ path, rendering: "ssr" as const, seo, access: seo ? "public" as const : "authenticated" as const, freshness: { mode: "request" as const }, reason: "Policy sample" });
function policy(...rules: ReturnType<typeof rule>[]): ResolveContext["renderPolicy"] { return { schema_version: 1, deployment: "server", visibility: "mixed", seo: true, reason: "Public samples", routes: rules }; }

test("source admission intersects concrete, localized and catch-all policy patterns", () => {
  assert(mayHavePublicPaths(["/products/[id]/"], policy(rule("/products/allowed/"))));
  assert(!mayHavePublicPaths(["/private/[id]/"], policy(rule("/public/[id]/"))));
  assert(mayHavePublicPaths(["/en/products/[id]/", "/zh/products/[id]/"], policy(rule("/en/products/one/"))));
  assert(!mayHavePublicPaths(["/en/products/[id]/"], policy(rule("/[lang]/products/[id]/"), rule("/en/products/[id]/", false))));
  assert(mayHavePublicPaths(["/docs/[[...slug]]/"], policy(rule("/docs/"))));
  assert(!mayHavePublicPaths(["/docs/[...slug]/"], policy(rule("/docs/"))));
  assert(mayHavePublicPaths(["/docs/[...slug]/"], policy(rule("/docs/[[...slug]]/"))));
  assert(!mayHavePublicPaths(["/docs/[...slug]/"], policy(rule("/docs/[[...slug]]/"), rule("/docs/[...slug]/", false))));
});


test("all-locales noindex leaves no candidate source patterns even without render policy", async () => {
  const { localizedPublicPatterns } = await import("./public-route-policy.ts");
  const route = { id: "products", path: "/products/[id]/" };
  const ctx = { languages: ["en", "zh-CN"], fallbackLanguage: "en" };
  assert.deepEqual(localizedPublicPatterns(route, { ...ctx, config: { route_overrides: { products: { en: { indexing: "noindex" }, "zh-CN": { indexing: "noindex" } } } } }), []);
  assert.equal(mayHavePublicPaths([], null), false);
  assert.deepEqual(localizedPublicPatterns(route, { ...ctx, config: { route_overrides: { products: { en: { indexing: "noindex" } } } } }), ["/zh-CN/products/[id]/"]);
  assert.deepEqual(localizedPublicPatterns(route, { ...ctx, defaultLocaleAtRoot: true, config: { route_overrides: {} } }), ["/products/[id]/", "/zh-CN/products/[id]/"]);
});
