import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { PHASE_PRODUCTION_BUILD } from "next/constants.js";
import { withEnter } from "../next.mjs";
import { populatePrebuiltAssetsCache, writeWorkerEnvelope } from "../server-postbuild.mjs";
import { build } from "../build.mjs";

function rootFor(t) {
  const scratch = path.resolve(".test-runtime"); mkdirSync(scratch, { recursive: true });
  const root = mkdtempSync(path.join(scratch, "server-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
const route = (extra = {}) => ({ path: "/products/[id]/", rendering: "ssr", seo: true, access: "public", freshness: { mode: "request" }, reason: "Fresh request-time product.", ...extra });
const policy = { schema_version: 1, deployment: "server", visibility: "mixed", seo: true, reason: "Formal test server.", routes: [route(), route({ path: "/admin/", seo: false, access: "authenticated" })] };

test("withEnter switches only through explicit policy and pins compiler tracing/metadata behavior", async (t) => {
  const root = rootFor(t);
  writeFileSync(path.join(root, "enter.render.json"), JSON.stringify(policy));
  const cwd = process.cwd;
  process.cwd = () => root;
  try {
    const config = await withEnter({ output: "export", htmlLimitedBots: /example/ })(PHASE_PRODUCTION_BUILD, {});
    assert.equal(config.output, "standalone");
    assert.equal(config.outputFileTracingRoot, process.env.NEXT_PRIVATE_OUTPUT_TRACE_ROOT || root);
    assert(config.htmlLimitedBots.test("Twitterbot"));
    assert.equal(JSON.parse(config.env.ENTER_RENDER_POLICY).deployment, "server");
    assert.equal(config.env.ENTER_RENDER_DEPLOYMENT, "server");
    assert(config.turbopack.rules["*.tsx"]);
  } finally { process.cwd = cwd; }
});

test("server-only assetPrefix uses the host release identity and overrides project configuration", async (t) => {
  const root = rootFor(t);
  writeFileSync(path.join(root, "enter.render.json"), JSON.stringify(policy));
  const previousCwd = process.cwd;
  const previousRelease = process.env.ENTER_RELEASE_ID;
  const previousPrefix = process.env.ENTER_ASSET_PREFIX;
  process.cwd = () => root;
  process.env.ENTER_RELEASE_ID = "r0123456789abcdef0123456789abcdef";
  process.env.ENTER_ASSET_PREFIX = `/_enter/assets/${process.env.ENTER_RELEASE_ID}`;
  try {
    const config = await withEnter({ assetPrefix: "https://untrusted.example" })(PHASE_PRODUCTION_BUILD, {});
    assert.equal(config.assetPrefix, process.env.ENTER_ASSET_PREFIX);
    rmSync(path.join(root, "enter.render.json"));
    process.env.ENTER_ASSET_PREFIX = "invalid-for-server-but-ignored-in-static";
    const staticConfig = await withEnter({})(PHASE_PRODUCTION_BUILD, {});
    assert.equal(staticConfig.output, "export");
    assert.equal(staticConfig.assetPrefix, undefined);
  } finally {
    process.cwd = previousCwd;
    for (const [key, value] of [["ENTER_RELEASE_ID", previousRelease], ["ENTER_ASSET_PREFIX", previousPrefix]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test("invalid policy removes stale descriptor/report before any compiler can run", (t) => {
  const root = rootFor(t);
  mkdirSync(path.join(root, "reports/seo"), { recursive: true });
  writeFileSync(path.join(root, "enter.artifact.json"), '{"kind":"static"}');
  writeFileSync(path.join(root, "reports/seo/report.json"), '{"score":{"total":100}}');
  writeFileSync(path.join(root, "enter.render.json"), "");
  assert.throws(() => build({ root }), /invalid or empty JSON/);
  assert(!existsSync(path.join(root, "enter.artifact.json")));
  assert(!existsSync(path.join(root, "reports/seo/report.json")));
});

test("the server config selects the pinned read-only ASSETS provider without writable cache components", async () => {
  for (const filename of ["../server/open-next.config.ts"]) {
    const { default: config } = await import(new URL(filename, import.meta.url));
    const provider = await config.default.override.incrementalCache();
    assert.equal(provider.name, "cf-static-assets-incremental-cache");
    assert.equal(config.default.override.queue, "dummy");
    assert.equal(config.default.override.tagCache, "dummy");
    assert.equal(config.buildCommand, "pnpm exec next build");
  }
});

test("server postbuild places exact prebuilt bytes including literal dollar segments inside existing ASSETS", (t) => {
  const root = rootFor(t);
  const member = `build-id/route-cache/APP_PAGE/${"a".repeat(64)}/$/index.cache`;
  const source = path.join(root, ".open-next/cache", member);
  const target = path.join(root, ".open-next/assets/cdn-cgi/_next_cache", member);
  mkdirSync(path.dirname(source), { recursive: true });
  mkdirSync(path.join(root, ".open-next/assets"), { recursive: true });
  writeFileSync(source, '{"type":"app","html":"compiled","rsc":"flight"}\n');
  writeFileSync(path.join(root, ".open-next/assets/public.svg"), "public asset");
  populatePrebuiltAssetsCache(root);
  assert.deepEqual(readFileSync(target), readFileSync(source));
  assert.equal(readFileSync(path.join(root, ".open-next/assets/public.svg"), "utf8"), "public asset");
});

test("prebuilt asset population removes stale cache generations and is repeatable", (t) => {
  const root = rootFor(t);
  mkdirSync(path.join(root, ".open-next/cache/new"), { recursive: true });
  mkdirSync(path.join(root, ".open-next/assets/cdn-cgi/_next_cache/old"), { recursive: true });
  writeFileSync(path.join(root, ".open-next/cache/new/page.cache"), "new");
  writeFileSync(path.join(root, ".open-next/assets/cdn-cgi/_next_cache/old/page.cache"), "stale");
  populatePrebuiltAssetsCache(root);
  populatePrebuiltAssetsCache(root);
  assert(!existsSync(path.join(root, ".open-next/assets/cdn-cgi/_next_cache/old")));
  assert.equal(readFileSync(path.join(root, ".open-next/assets/cdn-cgi/_next_cache/new/page.cache"), "utf8"), "new");
});

test("prebuilt population fails on missing source and refuses source/destination symlink escapes", (t) => {
  const root = rootFor(t);
  mkdirSync(path.join(root, ".open-next/assets"), { recursive: true });
  assert.throws(() => populatePrebuiltAssetsCache(root), /ENOENT/);
  mkdirSync(path.join(root, ".open-next/cache"));
  writeFileSync(path.join(root, "outside.cache"), "must not copy");
  symlinkSync(path.join(root, "outside.cache"), path.join(root, ".open-next/cache/link.cache"));
  assert.throws(() => populatePrebuiltAssetsCache(root), /regular file/);
  rmSync(path.join(root, ".open-next/cache/link.cache"));
  mkdirSync(path.join(root, "outside"));
  symlinkSync(path.join(root, "outside"), path.join(root, ".open-next/assets/cdn-cgi"));
  assert.throws(() => populatePrebuiltAssetsCache(root), /symlink/);
  assert(!existsSync(path.join(root, "outside/_next_cache")));
  rmSync(path.join(root, ".open-next/assets/cdn-cgi"));
  symlinkSync(path.join(root, "missing-directory"), path.join(root, ".open-next/assets/cdn-cgi"));
  assert.throws(() => populatePrebuiltAssetsCache(root), /symlink/);
  assert(!existsSync(path.join(root, "missing-directory")));
});

test("Worker envelope tightens indexing and private cache headers without authorizing requests", async (t) => {
  const root = rootFor(t);
  mkdirSync(path.join(root, ".open-next/assets"), { recursive: true });
  writeFileSync(path.join(root, ".open-next/worker.js"), 'export const Example = 42; export default { async fetch(request) { return new Response("<html><head></head><body>public shell</body></html>", { headers: { "Content-Type": request.headers.get("accept") || "text/html", "Cache-Control": "public,max-age=60" } }); } };');
  const withHome = { ...policy, routes: [...policy.routes, route({ path: "/", rendering: "ssg", freshness: { mode: "build" } }), route({ path: "/[lang]/", rendering: "ssg", freshness: { mode: "build" } })] };
  writeWorkerEnvelope(root, withHome, { indexable: true, ai: { search: true, ai_input: true, ai_train: false } });
  const module = await import(pathToFileURL(path.join(root, ".open-next/worker.js")));
  assert.equal(module.Example, 42);
  const privateResponse = await module.default.fetch(new Request("https://site.example/admin/"), {}, {});
  assert.equal(privateResponse.status, 200, "an indexing strategy cannot grant or deny authorization");
  assert.equal(privateResponse.headers.get("X-Robots-Tag"), "noindex");
  assert.match(privateResponse.headers.get("Cache-Control"), /private, no-store/);
  for (const accept of ["text/x-component", "application/json"]) {
    const response = await module.default.fetch(new Request("https://site.example/admin/", { headers: { accept } }), {}, {});
    assert.match(response.headers.get("Cache-Control"), /private, no-store/, "private RSC and API responses must not inherit public caching");
  }
  const staticResponse = await module.default.fetch(new Request("https://site.example/"), {}, {});
  assert.equal(staticResponse.headers.get("Cache-Control"), "public,max-age=60", "known public SSG can retain caching");
  const sitemapResponse = await module.default.fetch(new Request("https://site.example/sitemap.xml"), {}, {});
  assert.match(sitemapResponse.headers.get("Cache-Control"), /private, no-store/, "a broad locale policy cannot make a request-time sitemap cacheable");
  assert.equal(sitemapResponse.headers.get("X-Enter-Sitemap-Coverage"), "partial");
  for (const pathname of ["/products/%ZZ/", "/%FF", "/bad%"]) {
    const malformed = await module.default.fetch(new Request(`https://site.example${pathname}`), {}, {});
    assert.equal(malformed.status, 400); assert.match(malformed.headers.get("Cache-Control"), /no-store/);
  }
  const publicResponse = await module.default.fetch(new Request("https://site.example/products/new/"), {}, {});
  assert.equal(publicResponse.headers.get("X-Robots-Tag"), null);
  assert.match(publicResponse.headers.get("Cache-Control"), /no-store/);
  assert.equal(publicResponse.headers.get("Content-Signal"), "search=yes, ai-input=yes, ai-train=no");
  const unregistered = await module.default.fetch(new Request("https://site.example/unregistered/nested/"), {}, {});
  assert.equal(unregistered.headers.get("X-Robots-Tag"), "noindex");
  assert.throws(() => writeWorkerEnvelope(root, policy, { indexable: false, ai: {} }), /rebuild instead/);
  assert.match(readFileSync(path.join(root, ".open-next/worker.js"), "utf8"), /HTMLRewriter/);
});


test("server builds honor a shared dependency tracing root", async t => {
  const root = rootFor(t); writeFileSync(path.join(root, "enter.render.json"), JSON.stringify(policy));
  const previous = process.cwd; process.cwd = () => root;
  const saved = { NEXT_PRIVATE_OUTPUT_TRACE_ROOT: process.env.NEXT_PRIVATE_OUTPUT_TRACE_ROOT, ENTER_TURBOPACK_ROOT: process.env.ENTER_TURBOPACK_ROOT };
  delete process.env.NEXT_PRIVATE_OUTPUT_TRACE_ROOT; delete process.env.ENTER_TURBOPACK_ROOT;
  try {
    const sharedRoot = path.dirname(root);
    const config = await withEnter({ outputFileTracingRoot: sharedRoot })(PHASE_PRODUCTION_BUILD, {});
    assert.equal(config.outputFileTracingRoot, sharedRoot); assert.equal(config.turbopack.root, root.startsWith("/workspace/") ? "/workspace" : sharedRoot);
  } finally { process.cwd = previous; for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } }
});

test("a static build cannot republish an old dist when the compiler omits the export", t => {
  const root = rootFor(t);
  const bin = path.join(root, "bin");
  mkdirSync(bin);
  mkdirSync(path.join(root, "dist"));
  writeFileSync(path.join(root, "dist/index.html"), "<html><body>Previous release</body></html>");
  writeFileSync(path.join(root, "enter.artifact.json"), JSON.stringify({ kind: "static" }));
  writeFileSync(path.join(root, "seo.config.json"), JSON.stringify({ site: { name: "Fixture" } }));
  writeFileSync(path.join(root, "i18n.config.json"), JSON.stringify({ fallbackLng: "en", languages: [{ code: "en" }] }));
  writeFileSync(path.join(bin, "pnpm"), "#!/bin/sh\nexit 0\n", { mode: 0o700 });
  const previousPath = process.env.PATH;
  process.env.PATH = `${bin}:${previousPath}`;
  try {
    assert.throws(() => build({ root, quiet: true }), /dist\/index.html is missing/);
    assert(!existsSync(path.join(root, "enter.artifact.json")));
  } finally {
    process.env.PATH = previousPath;
  }
});

test("the formal static build passes its producer identity to the emitted descriptor", t => {
  const root = rootFor(t), bin = path.join(root, "bin");
  mkdirSync(bin);
  writeFileSync(path.join(root, "seo.config.json"), JSON.stringify({ site: { name: "Fixture" } }));
  writeFileSync(path.join(root, "i18n.config.json"), JSON.stringify({ fallbackLng: "en", languages: [{ code: "en" }] }));
  writeFileSync(path.join(bin, "pnpm"), "#!/bin/sh\nmkdir -p out\nprintf '%s' '<html><head><title>Fresh export</title></head><body><main>Fresh compiler output</main></body></html>' > out/index.html\n", { mode: 0o700 });
  const previousPath = process.env.PATH;
  process.env.PATH = `${bin}:${previousPath}`;
  try {
    const result = build({ root, quiet: true });
    const descriptor = JSON.parse(readFileSync(path.join(root, "enter.artifact.json"), "utf8"));
    assert.equal(result.artifact.adapter, "next-export");
    assert.equal(descriptor.adapter, "next-export");
    assert.equal(descriptor.kind, "static");
    assert.match(readFileSync(path.join(root, "dist/index.html"), "utf8"), /Fresh compiler output/);
  } finally { process.env.PATH = previousPath; }
});

test("a strict postbuild rejection removes the just-emitted descriptor", t => {
  const root = rootFor(t); const bin = path.join(root, "bin"); mkdirSync(bin);
  writeFileSync(path.join(root, "seo.config.json"), JSON.stringify({ site: { name: "Fixture" } }));
  writeFileSync(path.join(root, "i18n.config.json"), JSON.stringify({ fallbackLng: "en", languages: [{ code: "en" }] }));
  const compiler = path.join(bin, "pnpm");
  writeFileSync(compiler, "#!/bin/sh\nmkdir -p out\nprintf '%s' '<html><head></head><body><main>Fixture body</main></body></html>' > out/index.html\n");
  chmodSync(compiler, 0o700);
  const oldPath = process.env.PATH, oldStrict = process.env.ENTER_SEO_STRICT;
  process.env.PATH = `${bin}:${oldPath}`; process.env.ENTER_SEO_STRICT = "1";
  try {
    assert.throws(() => build({ root, quiet: true }), /SEO blockers/);
    assert(!existsSync(path.join(root, "enter.artifact.json")));
  } finally {
    process.env.PATH = oldPath;
    if (oldStrict === undefined) delete process.env.ENTER_SEO_STRICT; else process.env.ENTER_SEO_STRICT = oldStrict;
  }
});
