import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { loadRenderPolicy, validateRenderPolicy, validatePolicyFacts, validateRoutePath } from "../lib/render-policy.mjs";
import { pathMatches, renderPolicyAllowsSeo } from "../lib/render-policy-values.mjs";
import { observeNextRoutes, emitArtifact } from "../lib/artifact.mjs";

const route = (extra = {}) => ({ path: "/products/[id]/", rendering: "ssr", seo: true, access: "public", freshness: { mode: "request" }, reason: "Fresh HTML and metadata on every request.", ...extra });
const policy = (extra = {}) => ({ schema_version: 1, deployment: "server", visibility: "public", seo: true, reason: "Request-time public catalogue.", routes: [route()], ...extra });
function scratch(t) {
  const dir = path.resolve(".test-runtime"); mkdirSync(dir, { recursive: true });
  const root = mkdtempSync(path.join(dir, "render-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
function json(root, filename, value) {
  mkdirSync(path.dirname(path.join(root, filename)), { recursive: true });
  writeFileSync(path.join(root, filename), JSON.stringify(value));
}

test("absent policy is legacy static; empty and unknown fields are errors", (t) => {
  const root = scratch(t);
  assert.equal(loadRenderPolicy(root), null);
  writeFileSync(path.join(root, "enter.render.json"), "");
  assert.throws(() => loadRenderPolicy(root), /invalid or empty JSON/);
  assert.throws(() => validateRenderPolicy({ ...policy(), bindings: {} }), /unknown field/);
  assert.throws(() => validateRenderPolicy({ ...policy(), seo: undefined }), /boolean/);
  const missing = policy(); delete missing.seo;
  assert.throws(() => validateRenderPolicy(missing), /missing required field 'seo'/);
});

test("strict render invariants reject incompatible access, freshness and indexing", () => {
  for (const invalid of [
    policy({ routes: [] }), policy({ visibility: "private" }), policy({ seo: false }),
    policy({ routes: [route({ access: "authenticated", seo: false })] }),
    policy({ visibility: "private", seo: false, routes: [route({ seo: false })] }),
    policy({ deployment: "static" }), policy({ routes: [route({ freshness: { mode: "build" } })] }),
    policy({ routes: [route({ freshness: { mode: "request", max_age_seconds: 5 } })] }),
    policy({ routes: [route({ reason: "\0hidden" })] }),
    policy({ visibility: "mixed", routes: [route({ rendering: "ssg", access: "authenticated", seo: false, freshness: { mode: "build" } })] }),
  ]) assert.throws(() => validateRenderPolicy(invalid), /enter.render.json/);
  assert.throws(() => validateRenderPolicy(policy({ routes: [route({ freshness: { mode: "revalidate", max_age_seconds: 60 } })] })), /revalidate\/ISR is unsupported/);
  assert.throws(() => validateRenderPolicy(policy({ reason: "猫".repeat(1500) })), /UTF-8 bytes/);
});

test("server builds require a request-time page and account for every emitted SSR page", () => {
  const staticOnly = policy({ routes: [route({ rendering: "ssg", freshness: { mode: "build" } })] });
  assert.throws(() => validateRenderPolicy(staticOnly), /use static deployment/);
  const artifact = { kind: "server", routes: [
    { path: "/products/[id]", rendering: "ssr" },
    { path: "/news/", rendering: "ssg" },
    { path: "/sitemap.xml", rendering: "unknown" },
  ] };
  validatePolicyFacts(policy(), artifact);
  artifact.routes[1].rendering = "ssr";
  assert.throws(() => validatePolicyFacts(policy(), artifact), /news.*undeclared SSR/);
});

test("paths reject URLs, traversal, encoded ambiguity and equivalent duplicates", () => {
  for (const invalid of ["https://example.com/a", "//example.com/a", "/a/../b", "/%2e%2e/private", "/a%2fb", "/a%255b", "/a?x=1", "/a#x", "/a\\b", "/a//b", "/[...slug]/more", "/[bad.name]", "/[id]/[id]", "/catalogue/hello%20world/", "/a|b", "/a%7Cb", "/" + "猫".repeat(683)]) assert.throws(() => validateRoutePath(invalid), /enter.render.json/);
  assert.throws(() => validateRenderPolicy(policy({ routes: [route({ path: "/a/" }), route({ path: "/%61" })] })), /duplicate route/);
  for (const valid of ["/", "/catalogue/[id]/", "/catalogue/[product-id]/", "/docs/[...slug]", "/docs/[[...slug]]/", "/catalogue/新商品/"]) validateRoutePath(valid);
  assert(pathMatches("/docs/[[...slug]]/", "/docs/"));
  assert(!pathMatches("/docs/[...slug]/", "/docs/"));
  assert.throws(() => validateRoutePath("/catalogue/[id]/", { concrete: true }), /concrete/);
});

test("build facts cannot be fabricated from requested CSR or a client module", () => {
  assert.throws(() => validatePolicyFacts(policy(), { kind: "static", routes: [] }), /requested 'server'/);
  assert.throws(() => validatePolicyFacts(policy(), { kind: "server", routes: [] }), /observed missing/);
  const csr = policy({ deployment: "static", routes: [route({ path: "/admin/", rendering: "csr", freshness: { mode: "client" } })] });
  for (const rendering of ["ssg", "csr"]) validatePolicyFacts(csr, { kind: "static", routes: [{ path: "/admin", rendering }] });
  for (const rendering of ["ssr", "unknown"]) assert.throws(() => validatePolicyFacts({ ...csr, deployment: "server" }, { kind: "server", routes: [{ path: "/admin", rendering }] }), /does not prove pure CSR/);
});

test("private overlaps only tighten public pattern collection", () => {
  const value = policy({ visibility: "mixed", routes: [route(), route({ path: "/products/secret/", access: "authenticated", seo: false })] });
  validateRenderPolicy(value);
  assert(renderPolicyAllowsSeo(value, "/products/public/"));
  assert(!renderPolicyAllowsSeo(value, "/products/secret/"));
  assert(!renderPolicyAllowsSeo(value, "/unregistered/"));
});

test("Next manifests produce honest patterns, concrete SSG facts and static policy descriptors", (t) => {
  const root = scratch(t);
  json(root, ".next/prerender-manifest.json", { routes: { "/": { compute: "static", initialRevalidateSeconds: false }, "/en": { srcRoute: "/[lang]", compute: "static", initialRevalidateSeconds: false } }, dynamicRoutes: { "/[lang]": { fallback: false } } });
  json(root, ".next/server/app-paths-manifest.json", { "/page": "app/page.js", "/[lang]/page": "app/[lang]/page.js", "/products/[id]/page": "app/products/[id]/page.js", "/admin/page": "app/admin/page.js", "/api/products/route": "app/api/products/route.js" });
  const facts = observeNextRoutes(root);
  assert.equal(facts.find((entry) => entry.path === "/[lang]/").rendering, "ssg");
  assert.equal(facts.find((entry) => entry.path === "/en/").rendering, "ssg");
  assert.equal(facts.find((entry) => entry.path === "/products/[id]/").rendering, "ssr");
  assert.equal(facts.find((entry) => entry.path === "/admin/").rendering, "ssr");
  assert.equal(facts.find((entry) => entry.path === "/api/products/").rendering, "unknown");
  mkdirSync(path.join(root, "dist")); writeFileSync(path.join(root, "dist/index.html"), "<html/>");
  const staticPolicy = policy({ deployment: "static", routes: [route({ path: "/", rendering: "ssg", freshness: { mode: "build" } })] });
  assert.throws(() => emitArtifact(root, "static", staticPolicy), /invalid rendering fact/);
  json(root, ".next/server/app-paths-manifest.json", { "/page": "app/page.js", "/[lang]/page": "app/[lang]/page.js" });
  json(root, ".next/required-server-files.json", { config: { trailingSlash: false } });
  assert.deepEqual(emitArtifact(root, "static", staticPolicy).routes.map(entry => entry.path), ["/", "/[lang]", "/en"]);
  assert.deepEqual(emitArtifact(root, "static", null), { schema_version: 1, kind: "static", assets: "dist" });
});
