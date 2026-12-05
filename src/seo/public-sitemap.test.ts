import assert from "node:assert/strict";
import { createServer, type RequestListener } from "node:http";
import { test, type TestContext } from "node:test";
import { collectPublicSitemap, fetchPublicJson, PUBLIC_SITEMAP_LIMITS } from "./public-sitemap.ts";
import { fillPath, resolvePage } from "./resolve.ts";
import { localizedPublicPatterns } from "./public-route-policy.ts";
import type { ResolveContext, RouteDefinition } from "./types.ts";
import type { PublicUrlSource } from "./public-sitemap.ts";

const origin = "https://approved.example";
const urlsFor = (route: RouteDefinition, entry: { params: Record<string, string> }) => [{ url: origin + fillPath(route.path, entry.params) }];
async function sourceServer(t: TestContext, handler: RequestListener) {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); return new Promise<void>((resolve) => server.close(() => resolve())); });
  return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}
const publicSource = (sourceOrigin: string): PublicUrlSource => ({ id: "known-public-products", access: "public", freshness: "request", origin: sourceOrigin, path: "/list", entries: (value) => (value as { id: string; public?: boolean }[]).filter((row) => row.public !== false).map((row) => ({ params: { id: row.id } })) });

test("request-time listing reflects insertion/deletion, uses approved origin and sends no credentials", async (t) => {
  let rows = [{ id: "seed" }]; const requests: { method?: string; path?: string; authorization?: string; cookie?: string }[] = [];
  const data = await sourceServer(t, (req, res) => { requests.push({ method: req.method, path: req.url, authorization: req.headers.authorization, cookie: req.headers.cookie }); res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(rows)); });
  const route: RouteDefinition = { id: "product", path: "/products/[id]/", publicSource: publicSource(data) };
  const collect = () => collectPublicSitemap({ routes: [route], origin, indexable: true, urlsFor });
  assert.deepEqual((await collect()).items.map((item) => item.url), [origin + "/products/seed/"]);
  rows = [{ id: "seed" }, { id: "added-after-build" }];
  assert.equal((await collect()).items.length, 2);
  rows = rows.filter((row) => row.id !== "seed");
  const result = await collect(); assert.deepEqual(result.items.map((item) => item.url), [origin + "/products/added-after-build/"]);
  assert.equal(result.coverage.complete, false); assert.equal(result.coverage.status, "partial");
  assert(requests.every((req) => req.method === "GET" && req.path === "/list" && !req.authorization && !req.cookie));
});

test("restricted/noindex/policy-private routes and preview sites never call URL sources", async (t) => {
  let requests = 0;
  const data = await sourceServer(t, (_req, res) => { requests++; res.writeHead(200, { "Content-Type": "application/json" }).end('[{"id":"public"}]'); });
  const route: RouteDefinition = { id: "product", path: "/products/[id]/", publicSource: publicSource(data) };
  for (const extra of [{ access: "restricted" as const }, { indexing: "noindex" as const }]) assert.equal((await collectPublicSitemap({ routes: [{ ...route, ...extra }], origin, indexable: true, urlsFor })).items.length, 0);
  await collectPublicSitemap({ routes: [route], origin, indexable: false, urlsFor });
  const policy = { schema_version: 1 as const, deployment: "server" as const, visibility: "mixed" as const, seo: true, reason: "Private path", routes: [{ path: "/products/[id]/", rendering: "ssr" as const, access: "authenticated" as const, seo: false, freshness: { mode: "request" as const }, reason: "Private" }] };
  await collectPublicSitemap({ routes: [route], origin, indexable: true, urlsFor, policy });
  assert.equal(requests, 0);
});

test("a configured public locale enters the sitemap and switching it off stops source reads", async t => {
  let reads = 0;
  const data = await sourceServer(t, (_req, res) => { reads++; res.writeHead(200, { "Content-Type": "application/json" }).end('[{"id":"one"}]'); });
  const route: RouteDefinition = { id: "product", path: "/products/[id]/", indexing: "noindex", publicSource: publicSource(data) };
  const context: ResolveContext = {
    environment: "production", origin, languages: ["en", "zh-CN"], fallbackLanguage: "en",
    config: { schema_version: 1, site: { name: "Catalogue", default_title: "Catalogue", title_template: "%s", description: "Public products" }, indexing: "index", ai: { search: true, ai_input: true, ai_train: false, llms_txt: false }, route_overrides: { product: { en: { indexing: "index" } } } },
  };
  const collect = () => collectPublicSitemap({
    routes: [route], origin, indexable: true,
    patternsFor: current => localizedPublicPatterns(current, context),
    urlsFor: (current, entry) => context.languages.flatMap(language => {
      const page = resolvePage(context, current, language, entry.params);
      return page.indexing === "index" && page.url ? [{ url: page.url }] : [];
    }),
  });
  const enabled = await collect();
  assert.deepEqual(enabled.items.map(item => item.url), [origin + "/en/products/one/"]);
  assert.equal(reads, 1);
  context.config.route_overrides!.product!.en!.indexing = "noindex";
  assert.deepEqual((await collect()).items, []);
  assert.equal(reads, 1, "all-locales noindex does not fetch a public URL source");
  context.config.route_overrides!.product!.en!.indexing = "index";
  route.access = "restricted";
  assert.deepEqual((await collect()).items, []);
  assert.equal(reads, 1, "page settings never expose a restricted route");
});

test("sources reject redirects, response overflow, traversal, foreign canonical URLs and duplicate records", async (t) => {
  const data = await sourceServer(t, (req, res) => {
    if (req.url === "/redirect") res.writeHead(302, { Location: "https://unapproved.example/" }).end();
    else if (req.url === "/large") res.writeHead(200, { "Content-Type": "application/json", "Content-Length": String(PUBLIC_SITEMAP_LIMITS.source_bytes + 1) }).end();
    else res.writeHead(200, { "Content-Type": "application/json" }).end('[{"id":"same"},{"id":"same"}]');
  });
  await assert.rejects(fetchPublicJson(data, "/redirect"), /without redirects/);
  await assert.rejects(fetchPublicJson(data, "/large"), /1 MiB/);
  await assert.rejects(fetchPublicJson(data, "/%2e%2e/private"), /traversal/);
  await assert.rejects(fetchPublicJson("https://user:password@approved.example", "/list"), /origin/);
  const route: RouteDefinition = { id: "product", path: "/products/[id]/", publicSource: publicSource(data) };
  await assert.rejects(collectPublicSitemap({ routes: [route], origin, indexable: true, urlsFor }), /Duplicate/);
  await assert.rejects(collectPublicSitemap({ routes: [{ id: "home", path: "/" }], origin, indexable: true, urlsFor: () => [{ url: "https://unapproved.example/" }] }), /canonical origin/);
});

test("candidate policy filtering removes private paths and source params cannot escape their route", async (t) => {
  let rows = [{ id: "allowed" }, { id: "hidden" }];
  const data = await sourceServer(t, (_req, res) => res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(rows)));
  const route: RouteDefinition = { id: "product", path: "/products/[id]/", publicSource: publicSource(data) };
  const policy = { schema_version: 1 as const, deployment: "server" as const, visibility: "mixed" as const, seo: true, reason: "Public catalogue", routes: [{ path: "/products/[id]/", rendering: "ssr" as const, access: "public" as const, seo: true, freshness: { mode: "request" as const }, reason: "Public" }, { path: "/products/hidden/", rendering: "ssr" as const, access: "authenticated" as const, seo: false, freshness: { mode: "request" as const }, reason: "Private" }] };
  const result = await collectPublicSitemap({ routes: [route], origin, indexable: true, urlsFor, policy });
  assert.deepEqual(result.items.map((item) => item.url), [origin + "/products/allowed/"]);
  rows = [{ id: "../admin" }];
  await assert.rejects(collectPublicSitemap({ routes: [route], origin, indexable: true, urlsFor }), /Unsafe/);
  rows = [{ id: "a/b" }];
  await assert.rejects(collectPublicSitemap({ routes: [route], origin, indexable: true, urlsFor }), /Unsafe/);
});

test("global source/URL budgets and a stalled response stay bounded", async (t) => {
  let size = 128; let reads = 0;
  const data = await sourceServer(t, (req, res) => {
    reads++;
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.url === "/stall") { res.write("["); return; }
    res.end(JSON.stringify(Array.from({ length: size }, (_, id) => ({ id: String(id) }))));
  });
  const routes = Array.from({ length: 9 }, (_, id): RouteDefinition => ({ id: `route-${id}`, path: `/group-${id}/[id]/`, publicSource: { ...publicSource(data), id: `source-${id}` } }));
  const cappedUrls = await collectPublicSitemap({ routes, origin, indexable: true, urlsFor });
  assert.equal(cappedUrls.items.length, 512); assert.equal(cappedUrls.coverage.truncated, true);
  size = 1; reads = 0;
  const cappedSources = await collectPublicSitemap({ routes, origin, indexable: true, urlsFor });
  assert.equal(cappedSources.coverage.sources, 8); assert.equal(cappedSources.items.length, 8); assert.equal(reads, 8); assert.equal(cappedSources.coverage.complete, false);
  await assert.rejects(fetchPublicJson(data, "/stall", { deadline: Date.now() + 30 }));
});

test("known URL caps are explicit and missing sources stay incomplete without calling legacy entries", async (t) => {
  const data = await sourceServer(t, (_req, res) => res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(Array.from({ length: 130 }, (_, id) => ({ id: String(id) })))));
  const route: RouteDefinition = { id: "product", path: "/products/[id]/", publicSource: publicSource(data) };
  const result = await collectPublicSitemap({ routes: [route, { id: "unknown", path: "/unknown/[id]/", entries() { throw new Error("Legacy build-only source must not run"); } }], origin, indexable: true, urlsFor });
  assert.equal(result.items.length, 128); assert.equal(result.coverage.truncated, true); assert.equal(result.coverage.complete, false); assert.deepEqual(result.coverage.omitted_dynamic_routes, ["unknown"]);
  await assert.rejects(fetchPublicJson(data, "/list", { deadline: Date.now() - 1 }), /budget/);
});


test("concrete policy grants and a restricted synthetic path do not hide real entries", async (t) => {
  const data = await sourceServer(t, (_req, res) => res.writeHead(200, { "Content-Type": "application/json" }).end('[{"id":"allowed"}]'));
  const route: RouteDefinition = { id: "product", path: "/products/[id]/", publicSource: publicSource(data) };
  const rule = { path: "/products/allowed/", rendering: "ssr" as const, access: "public" as const, seo: true, freshness: { mode: "request" as const }, reason: "Public" };
  const policy = { schema_version: 1 as const, deployment: "server" as const, visibility: "mixed" as const, seo: true, reason: "Public catalogue", routes: [rule] };
  assert.deepEqual((await collectPublicSitemap({ routes: [route], origin, indexable: true, urlsFor, policy })).items.map(item => item.url), [origin + "/products/allowed/"]);
  policy.routes.push({ ...rule, path: "/products/public-sitemap-probe/", seo: false });
  assert.equal((await collectPublicSitemap({ routes: [route], origin, indexable: true, urlsFor, policy })).items.length, 1);
});

test("source exhaustion retains later static routes", async (t) => {
  const data = await sourceServer(t, (_req, res) => res.writeHead(200, { "Content-Type": "application/json" }).end('[{"id":"one"}]'));
  const routes: RouteDefinition[] = Array.from({ length: 9 }, (_, id) => ({ id: `r${id}`, path: `/r${id}/[id]/`, publicSource: { ...publicSource(data), id: `s${id}` } }));
  routes.push({ id: "home", path: "/" });
  const result = await collectPublicSitemap({ routes, origin, indexable: true, urlsFor });
  assert(result.items.some(item => item.url === origin + "/"));
});


test("excluded dynamic sources neither consume budget nor fail unrelated public sitemaps", async t => {
  let reads = 0;
  const data = await sourceServer(t, (_req, res) => { reads++; res.writeHead(200, { "Content-Type": "application/json" }).end('[{"id":"one"}]'); });
  const routes: RouteDefinition[] = Array.from({ length: 8 }, (_, i) => ({ id: `private-${i}`, path: `/private-${i}/[id]/`, publicSource: { ...publicSource(data), id: `source-${i}`, entries() { throw new Error("Excluded source was fetched"); } } }));
  routes.push({ id: "public", path: "/public/[id]/", publicSource: publicSource(data) });
  const rule = { path: "/public/[id]/", rendering: "ssr" as const, seo: true, access: "public" as const, freshness: { mode: "request" as const }, reason: "Public listing" };
  const policy = { schema_version: 1 as const, deployment: "server" as const, visibility: "mixed" as const, seo: true, reason: "Mixed routes", routes: [rule, { ...rule, path: "/private-0/[id]/", seo: false }] };
  const result = await collectPublicSitemap({ routes, origin, indexable: true, urlsFor, policy });
  assert.equal(reads, 1); assert.deepEqual(result.items.map(item => item.url), [origin + "/public/one/"]);
});

test("optional catch-all sitemap entries include the parent and nested paths", async (t) => {
  let params: Record<string, string>[] = [{}, { slug: "guides/start" }];
  const api = await sourceServer(t, (_req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(params));
  });
  const source: PublicUrlSource = { ...publicSource(api), entries: value => (value as Record<string, string>[]).map(params => ({ params })) };
  const route = { id: "docs", path: "/docs/[[...slug]]", publicSource: source };
  const list = (path = route.path) => collectPublicSitemap({ routes: [{ ...route, path }], origin, indexable: true, urlsFor });

  const { items } = await list();
  assert.deepEqual(items.map(item => item.url), [origin + "/docs", origin + "/docs/guides/start"]);
  params = [{ slug: "" }];
  assert.deepEqual((await list()).items.map(item => item.url), [origin + "/docs"]);
  params = [{ slug: "../private" }];
  await assert.rejects(list(), /Unsafe/);
  params = [{ typo: "other" }];
  await assert.rejects(list(), /registered route/);
  params = [{}];
  await assert.rejects(list("/docs/[...slug]"), /param/i);
  params = [{ slug: "guides/start" }];
  await assert.rejects(list("/docs/[slug]"), /Unsafe/);
});
