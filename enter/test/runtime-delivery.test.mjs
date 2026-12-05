import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { packageRuntime } from "../runtime-package.mjs";
import { builtPublicPaths, runRuntimeSeo, runtimeRunOptions, runtimeSamplePaths } from "../runtime-seo-run.mjs";
import { collectRuntimePackage, packageDigest, serverBuild } from "../lib/runtime-package.mjs";
import { containedPath, MAX_PACKAGE_BYTES, memberName, publicAssetPaths, regularTree } from "../lib/runtime-files.mjs";
import { isolatedEnvironment, minimalRuntimeConfig, startOwnedProcess } from "../lib/runtime-process.mjs";
import { runtimeRelease } from "../lib/runtime-release.mjs";
import { shortAuditScratchRoot } from "./helpers/audit-scratch.mjs";

const template = fileURLToPath(new URL("../../", import.meta.url));
const healthy = '<html lang="en"><head><title>Public runtime delivery sample</title><meta name="description" content="A public synthetic document with complete request-time metadata for isolated local workerd delivery verification."><meta name="robots" content="noindex"><meta property="og:title" content="Public runtime delivery sample"><meta property="og:description" content="Public synthetic description."><meta name="twitter:title" content="Public runtime delivery sample"><meta name="twitter:description" content="Public synthetic description."><meta name="twitter:card" content="summary"></head><body><main><h1>Public runtime delivery</h1><p>Synthetic public content.</p></main></body></html>';
function fixture(t, { release = true, worker } = {}) {
  const base = path.resolve(".test-runtime"); mkdirSync(base, { recursive: true });
  const root = mkdtempSync(path.join(base, "delivery-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (name, data) => { const filename = path.join(root, name); mkdirSync(path.dirname(filename), { recursive: true }); writeFileSync(filename, data); };
  const json = (name, data) => put(name, JSON.stringify(data));
  const route = (extra = {}) => ({ path: "/products/[id]/", rendering: "ssr", seo: true, access: "public", freshness: { mode: "request" }, reason: "Synthetic public route.", ...extra });
  const policy = { schema_version: 1, deployment: "server", visibility: "mixed", seo: true, reason: "Synthetic local delivery.", routes: [route(), route({ path: "/private/", access: "authenticated", seo: false, rendering: "csr", freshness: { mode: "client" } })] };
  const artifact = { schema_version: 1, kind: "server", adapter: "opennext", runtime: "cloudflare-workers", entry: ".open-next/worker.js", assets: ".open-next/assets", routes: policy.routes.map((route, i) => ({ id: `route-${i}`, path: route.path, rendering: route.rendering })) };
  json("enter.render.json", policy); json("enter.artifact.json", artifact);
  json("seo.config.json", { site: { name: "Synthetic runtime" }, indexing: "index" });
  json("i18n.config.json", { fallbackLng: "en", languages: [{ code: "en" }] });
  put(".next/BUILD_ID", "delivery-build\n");
  const identity = release ? { release_id: "r0123456789abcdef0123456789abcdef", asset_prefix: "/_enter/assets/r0123456789abcdef0123456789abcdef" } : { release_id: null, asset_prefix: null };
  json(".open-next/enter-runtime.json", { schema_version: 1, build_id: "delivery-build", ...identity });
  json(".next/required-server-files.json", { config: { assetPrefix: identity.asset_prefix || "" } });
  put(".open-next/worker.js", worker || `export default { async fetch(request, env) { if (env.LEAK || env.CLOUDFLARE_API_TOKEN || process.env.RUNTIME_SECRET) throw new Error("Credentials leaked"); return new Response(${JSON.stringify(healthy)}, { headers: { "Content-Type": "text/html", "Cache-Control": "private, no-store" } }); } };`);
  const cachePath = `/cdn-cgi/_next_cache/delivery-build/route-cache/APP_PAGE/${"a".repeat(64)}/$/index.cache`;
  put(`.open-next/assets${cachePath}`, '{"html":"immutable built bytes"}\n');
  put(".open-next/assets/_next/static/chunk.js", "console.log('immutable release');\n");
  put(".open-next/assets/icon.svg", "<svg xmlns=\"http://www.w3.org/2000/svg\"/>\n");
  put(".open-next/assets/private.html", "must not be a public versioned asset");
  put(".open-next/assets/_headers", "/*\n X-Robots-Tag: noindex\n");
  put(".open-next/assets/_next/static/chunk.js.map", "source map omitted");
  put(".dev.vars", "LEAK=private-dev-var\n"); put(".env", "CLOUDFLARE_API_TOKEN=private-env-token\n");
  json("wrangler.jsonc", { main: "must-not-run.js", vars: { LEAK: "private-config-var" }, account_id: "private-account", kv_namespaces: [{ binding: "PRIVATE", id: "private-binding" }] });
  return { root, put, json, policy, artifact, cachePath, identity };
}
function fakeBundle(root) {
  const job = path.join(root, "fake-job"); const bundle = path.join(job, "bundle"); mkdirSync(bundle, { recursive: true });
  writeFileSync(path.join(bundle, "main.mjs"), "export default {};\n");
  writeFileSync(path.join(bundle, "README.md"), "Wrangler generated README");
  writeFileSync(path.join(bundle, "main.mjs.map"), "source map");
  const metafile = path.join(job, "meta.json");
  writeFileSync(metafile, JSON.stringify({ outputs: { "bundle/main.mjs": { entryPoint: path.join(root, ".open-next/worker.js") } } }));
  return { bundle, metafile };
}

test("runtime release identity requires an exact host prefix and never accepts a URL or traversal", () => {
  assert.deepEqual(runtimeRelease({}), { release_id: null, asset_prefix: null });
  assert.deepEqual(runtimeRelease({ ENTER_RELEASE_ID: "rabc", ENTER_ASSET_PREFIX: "/_enter/assets/rabc" }), { release_id: "rabc", asset_prefix: "/_enter/assets/rabc" });
  for (const env of [{ ENTER_RELEASE_ID: "a" }, { ENTER_ASSET_PREFIX: "/_enter/assets/a" }, { ENTER_RELEASE_ID: "../a", ENTER_ASSET_PREFIX: "/_enter/assets/../a" }, { ENTER_RELEASE_ID: "a", ENTER_ASSET_PREFIX: "https://site.example/_enter/assets/a" }, { ENTER_RELEASE_ID: "a", ENTER_ASSET_PREFIX: "/_enter/assets/b" }]) assert.throws(() => runtimeRelease(env), /release assets/);
});

test("packaging accepts only a matching successful server build and build-time release identity", (t) => {
  const { root, json } = fixture(t);
  assert.equal(serverBuild(root).buildId, "delivery-build");
  const descriptor = readFileSync(path.join(root, "enter.artifact.json"));
  rmSync(path.join(root, "enter.artifact.json"));
  symlinkSync(path.join(root, ".next/BUILD_ID"), path.join(root, "enter.artifact.json"));
  assert.throws(() => serverBuild(root), /symlink/);
  rmSync(path.join(root, "enter.artifact.json")); writeFileSync(path.join(root, "enter.artifact.json"), descriptor);
  json(".next/required-server-files.json", { config: { assetPrefix: "/_enter/assets/wrong" } });
  assert.throws(() => serverBuild(root), /assetPrefix/);
  json("enter.artifact.json", { schema_version: 1, kind: "static", assets: "dist" });
  assert.throws(() => serverBuild(root), /static artifacts cannot/);
});

test("package bytes, MIME types, cache namespace, main selection and digest are deterministic", (t) => {
  const { root, cachePath } = fixture(t);
  const { bundle, metafile } = fakeBundle(root);
  writeFileSync(path.join(bundle, "lookup.wasm"), Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]));
  writeFileSync(path.join(bundle, "lookup.txt"), "hello text\n");
  const { value, json } = collectRuntimePackage(serverBuild(root), bundle, metafile);
  assert.equal(value.main_module, "main.mjs");
  assert.deepEqual(value.modules.map((entry) => [entry.name, entry.content_type]), [["lookup.txt", "text/plain"], ["lookup.wasm", "application/wasm"], ["main.mjs", "application/javascript+module"]]);
  const cache = value.assets.find((entry) => entry.path === cachePath);
  assert.deepEqual(Buffer.from(cache.content_base64, "base64"), readFileSync(path.join(root, ".open-next/assets", cachePath)));
  assert(!json.includes(".map\"")); assert(!value.modules.some((entry) => entry.name === "README.md"));
  assert.equal(value.artifact_sha256, packageDigest(value));
  assert.equal(value.artifact_sha256, collectRuntimePackage(serverBuild(root), bundle, metafile).value.artifact_sha256);
  assert.deepEqual(value.public_asset_paths, ["/_next/static/chunk.js", "/icon.svg"]);
  const changed = structuredClone(value); changed.modules[0].content_type = "application/octet-stream";
  assert.notEqual(packageDigest(changed), value.artifact_sha256);
});

test("regular file inventories reject traversal, aliases, symlinks, unsupported modules and oversized JSON", (t) => {
  for (const name of ["../outside", "/absolute", "a//b", "a/./b", "a/%2e%2e/b", "a/%2f/b", "a/%252e/b", "a\\b", "a?b", "a#b"]) assert.throws(() => memberName(name));
  const { root, put } = fixture(t);
  const { bundle, metafile } = fakeBundle(root);
  put(".open-next/assets/a", "a"); put(".open-next/assets/%61", "alias");
  assert.throws(() => regularTree(path.join(root, ".open-next/assets")), /Duplicate/);
  rmSync(path.join(root, ".open-next/assets/%61"));
  symlinkSync(path.join(root, ".next/BUILD_ID"), path.join(root, ".open-next/assets/link.map"));
  assert.throws(() => collectRuntimePackage(serverBuild(root), bundle, metafile), /symlink/);
  rmSync(path.join(root, ".open-next/assets/link.map"));
  writeFileSync(path.join(bundle, "unrecognized.xyz"), "unknown");
  assert.throws(() => collectRuntimePackage(serverBuild(root), bundle, metafile), /Unsupported Wrangler module/);
  rmSync(path.join(bundle, "unrecognized.xyz"));
  writeFileSync(path.join(bundle, "large.bin"), ""); truncateSync(path.join(bundle, "large.bin"), MAX_PACKAGE_BYTES);
  assert.throws(() => collectRuntimePackage(serverBuild(root), bundle, metafile), /bound|64 MiB/);
  symlinkSync(path.join(root, ".next"), path.join(root, "output-link"));
  assert.throws(() => containedPath(root, "output-link/stolen.json", { missing: true }), /symlink/);
});

test("isolated config/env never carry caller credentials or project configuration", (t) => {
  const { root } = fixture(t);
  const previous = process.env.CLOUDFLARE_API_TOKEN; process.env.CLOUDFLARE_API_TOKEN = "must-not-inherit";
  try {
    const env = isolatedEnvironment(root);
    assert(!env.CLOUDFLARE_API_TOKEN); assert(!env.NODE_OPTIONS);
    assert.equal(env.HOME, path.join(root, "home"));
    assert.notEqual(env.HOME, process.env.HOME);
    assert.equal(statSync(env.HOME).mode & 0o777, 0o700);
    const probe = spawnSync(process.execPath, ["--input-type=module", "-e", `
      import assert from "node:assert/strict";
      import { homedir } from "node:os";
      import { mkdirSync, writeFileSync } from "node:fs";
      import path from "node:path";
      assert.equal(homedir(), ${JSON.stringify(path.join(root, "home"))});
      mkdirSync(path.join(homedir(), ".wrangler"));
      writeFileSync(path.join(homedir(), ".wrangler/probe"), "owned job only");
    `], { cwd: root, env, encoding: "utf8" });
    assert.equal(probe.status, 0, probe.stderr);
    assert.equal(readFileSync(path.join(env.HOME, ".wrangler/probe"), "utf8"), "owned job only");
    assert.equal(env.CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV, "false");
    assert.deepEqual(Object.keys(minimalRuntimeConfig("worker.js")).sort(), ["compatibility_date", "compatibility_flags", "main", "name"]);
  } finally { if (previous === undefined) delete process.env.CLOUDFLARE_API_TOKEN; else process.env.CLOUDFLARE_API_TOKEN = previous; }
});

test("isolated tooling rejects a home redirected outside its owned job", t => {
  const { root } = fixture(t);
  const target = path.join(root, "unrelated-home");
  mkdirSync(target);
  symlinkSync(target, path.join(root, "home"));
  assert.throws(() => isolatedEnvironment(root), /symlink/);
  assert.deepEqual(readdirSync(target), []);
});

test("sample selection never invents dynamic params or accepts arbitrary target/duplicate options", (t) => {
  const { root, policy } = fixture(t);
  assert.throws(() => runtimeSamplePaths(policy), { code: "RUNTIME_UNAVAILABLE" });
  assert.deepEqual(runtimeSamplePaths(policy, ["/products/public/"]), ["/products/public/"]);
  assert.throws(() => runtimeRunOptions(["--url=http://127.0.0.1:8787"], root), /Usage/);
  assert.throws(() => runtimeRunOptions(["--json", "--json"], root), /Usage/);
  assert.throws(() => runtimeRunOptions(["--paths=/products/[id]/"], root));
  assert.deepEqual(publicAssetPaths([{ path: "/_next/static/a.js" }, { path: "/cdn-cgi/_next_cache/a.cache" }, { path: "/robots.txt" }, { path: "/index.html" }, { path: "/_next/static/article.md" }, { path: "/_next/static/sitemap.xml" }]), ["/_next/static/a.js"]);
});

test("default sampling uses finite compiler and existing registry sitemap entries without inventing dynamic URLs", (t) => {
  const { root, put, json, policy } = fixture(t);
  json(".next/prerender-manifest.json", { routes: { "/products/built/": {}, "/products/feed.xml": { routeType: "route" }, "/private/": {} } });
  json("seo.config.json", { site: { name: "Synthetic runtime", origin: "https://public.enter.invalid" } });
  json("reports/seo/build-context.json", { environment: "production", origin: "https://public.enter.invalid", origin_source: "build" });
  put(`.open-next/assets/cdn-cgi/_next_cache/delivery-build/route-cache/APP_ROUTE/${"a".repeat(64)}/$/sitemap.xml.cache`, JSON.stringify({ type: "route", meta: { status: 200 }, body: '<urlset><url><loc>https://public.enter.invalid/products/registered/</loc></url><url><loc>https://elsewhere.invalid/products/external/</loc></url><url><loc>https://public.enter.invalid/private/</loc></url></urlset>' }));
  assert.deepEqual(runtimeSamplePaths(policy, undefined, builtPublicPaths(serverBuild(root))), ["/products/built/", "/products/registered/"]);
  const inventory = Array.from({ length: 260 }, (_, i) => `/products/${i}/`);
  assert.deepEqual(runtimeSamplePaths(policy, undefined, inventory), inventory);
});

test("real Wrangler emits imported wasm/text module names and never loads project secrets", { timeout: 60000 }, async (t) => {
  const { root, put } = fixture(t, { worker: 'import bytes from "./tiny.wasm"; import text from "./hello.txt"; export default { fetch(request, env) { return new Response(String(bytes instanceof WebAssembly.Module) + text + String(Boolean(env.LEAK))); } };' });
  put(".open-next/tiny.wasm", Buffer.from([0, 97, 115, 109, 1, 0, 0, 0])); put(".open-next/hello.txt", "public text");
  const value = await packageRuntime({ root });
  assert.equal(value.main_module, "worker.js");
  assert(value.modules.some((module) => module.content_type === "application/wasm" && /tiny\.wasm$/.test(module.name)));
  assert(value.modules.some((module) => module.content_type === "text/plain" && /hello\.txt$/.test(module.name)));
  assert.equal(value.artifact_sha256, packageDigest(JSON.parse(readFileSync(path.join(root, ".enter-runtime/package.json"), "utf8"))));
  assert.deepEqual(readdirSync(path.join(root, ".enter-runtime")), ["package.json"]);
  assert(!JSON.stringify(value).includes("private-env-token"));
});

test("owned workerd scans only public samples, serves retained-prefix assets and cleans on success/cancellation", { timeout: 60000 }, async (t) => {
  const { root, identity, cachePath } = fixture(t);
  const prior = process.env.RUNTIME_SECRET; process.env.RUNTIME_SECRET = "private-runtime-secret";
  const priorCommit = process.env.ENTER_SEO_COMMIT; process.env.ENTER_SEO_COMMIT = "ABCDEF0123456789ABCDEF0123456789ABCDEF0123";
  let target;
  try {
    const report = await runRuntimeSeo({ root, paths: ["/products/public/", "/private/", "/unknown/"], onReady: async (runtime) => {
      target = runtime.target;
      const response = await fetch(`${target}${identity.asset_prefix}/_next/static/chunk.js`);
      assert.equal(response.status, 200); assert.match(await response.text(), /immutable release/);
      for (const filename of ["/icon.svg", "/_next/static/chunk.js"]) {
        const asset = await fetch(target + filename); assert.equal(asset.status, 200); assert(!asset.headers.get("content-type").includes("text/html")); await asset.body.cancel();
      }
      for (const filename of [cachePath, "/private.html", "/robots.txt"]) {
        assert.equal((await fetch(`${target}${identity.asset_prefix}${filename}`)).status, 404);
        if (filename !== "/robots.txt") assert.equal((await fetch(`${target}${filename}`)).status, 404);
      }
    } });
    assert.equal(report.scope, "runtime"); assert.equal(report.score.total, null);
    assert.equal(report.source.commit, "abcdef0123456789abcdef0123456789abcdef0123");
    assert.equal(report.coverage.status, "partial"); assert.equal(report.coverage.checked_pages, 1);
    assert.equal(report.coverage.coverage_complete, false); assert.equal(report.coverage.target_pages, null);
    assert.equal(report.coverage.excluded_paths, 2); assert.deepEqual(report.coverage.sampled_urls, ["/products/public/"]);
    assert.equal(report.coverage.known_routes, 1); assert.equal(report.samples.length, 2);
    assert(report.coverage.limitations.length > 0); assert.equal(report.summary.error, 0);
    assert.equal(report.provenance.release_id, identity.release_id);
    assert.equal(report.provenance.descriptor_sha256, createHash("sha256").update(readFileSync(path.join(root, "enter.artifact.json"))).digest("hex"));
    assert.equal(report.provenance.source, "local-workerd"); assert.match(report.provenance.artifact_sha256, /^[0-9a-f]{64}$/);
    assert.equal(report.provenance.wrangler_version, "4.152.0"); assert.match(report.provenance.workerd_supported_date, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(JSON.parse(readFileSync(path.join(root, "reports/seo/report.json"), "utf8")).provenance.build_id, "delivery-build");
    assert.deepEqual(readdirSync(path.join(root, ".enter-runtime")), []);
    await assert.rejects(fetch(target, { signal: AbortSignal.timeout(1000) }));
    const cancelled = new AbortController();
    await assert.rejects(runRuntimeSeo({ root, paths: ["/products/public/"], signal: cancelled.signal, onReady() { cancelled.abort(new Error("cancelled deliberately")); } }), /cancelled/);
    assert.deepEqual(readdirSync(path.join(root, ".enter-runtime")), []);
  } finally {
    if (prior === undefined) delete process.env.RUNTIME_SECRET; else process.env.RUNTIME_SECRET = prior;
    if (priorCommit === undefined) delete process.env.ENTER_SEO_COMMIT; else process.env.ENTER_SEO_COMMIT = priorCommit;
  }
});

test("runtime enter-seo audit stays URL-scoped and persists typed missing-engine failures before owned cleanup", { timeout: 60000 }, async t => {
  shortAuditScratchRoot(t);
  const logicalOrigin = "https://synthetic.example.invalid";
  const { root } = fixture(t, { worker: `export default { async fetch(request) { if (new URL(request.url).origin !== ${JSON.stringify(logicalOrigin)}) throw new Error("Logical request origin was not preserved"); return new Response(${JSON.stringify(healthy)}, { headers: { "Content-Type": "text/html" } }); } };` });
  const saved = { lighthouse: process.env.ENTER_LIGHTHOUSE_BIN, seomator: process.env.ENTER_SEOMATOR_BIN, commit: process.env.ENTER_SEO_COMMIT, origin: process.env.ENTER_SITE_ORIGIN };
  process.env.ENTER_LIGHTHOUSE_BIN = path.join(root, "missing-lighthouse"); process.env.ENTER_SEOMATOR_BIN = path.join(root, "missing-seomator"); process.env.ENTER_SEO_COMMIT = "c".repeat(40); process.env.ENTER_SITE_ORIGIN = logicalOrigin;
  let target;
  try {
    const report = await runRuntimeSeo({ root, paths: ["/products/public/", "/products/关于/"], audit: true, auditTimeoutMs: 1000, onReady(runtime) { target = runtime.target; } });
    assert.deepEqual(report.route_audits.map(item => item.url), [logicalOrigin + "/products/public/", logicalOrigin + "/products/%E5%85%B3%E4%BA%8E/"]);
    assert.deepEqual(report.route_audit_failures, []);
    assert(report.pages.some(page => page.path === "/products/关于/"));
    assert(report.route_audits.every(item => item.provenance.transport_origin === target));
    assert.equal(report.score.total, null); assert.equal(report.audit.scope, "url"); assert.equal(report.audit.url, `${logicalOrigin}/products/public/`);
    assert.equal(report.audit.schema_version, 2); assert.equal(report.audit.engine, "enter-seo");
    assert.equal(report.audit.method, "enter-seo-lighthouse-seomator-v1"); assert.equal(report.score.method, report.audit.method);
    assert.equal(report.audit.provenance.transport_origin, target); assert.equal(report.audit.provenance.logical_origin, logicalOrigin);
    assert.equal(report.audit.provenance.network_mapping, "verified-origin-to-owned-loopback-v1");
    assert(report.samples.every(sample => sample.status === "checked"));
    assert.equal(report.audit.status, "failed"); assert.deepEqual(report.audit.dimensions, []);
    assert.equal(report.audit.provenance.source_commit, "c".repeat(40)); assert.equal(report.audit.provenance.artifact_sha256, report.provenance.artifact_sha256);
    assert.equal(report.audit.engines.lighthouse.status, "unavailable"); assert.equal(report.audit.engines.seomator.code, "AUDIT_DEPENDENCY_MISSING");
    assert.deepEqual(report.engineering.pages, report.pages); assert.equal(report.coverage.coverage_complete, false);
    assert.deepEqual(readdirSync(path.join(root, ".enter-runtime")), []);
    assert.equal(JSON.parse(readFileSync(path.join(root, "reports/seo/report.json"))).audit.status, "failed");
    await assert.rejects(fetch(target, { signal: AbortSignal.timeout(1000) }));
    assert.equal(runtimeRunOptions(["--audit", "--browser-timeout-ms=1000"]).audit, true);
    assert.throws(() => runtimeRunOptions(["--audit", "--browser-timeout-ms=not-a-number"]), /browser-timeout/);
  } finally {
    for (const [key, value] of [["ENTER_LIGHTHOUSE_BIN", saved.lighthouse], ["ENTER_SEOMATOR_BIN", saved.seomator], ["ENTER_SEO_COMMIT", saved.commit], ["ENTER_SITE_ORIGIN", saved.origin]]) if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
});

test("failed dry-run suppresses generated diagnostics and removes only its own temporary config", { timeout: 30000 }, async (t) => {
  const { root } = fixture(t, { worker: "SECRET_SUPPLIED_IN_GENERATED_SOURCE=;this is invalid source" });
  const result = spawnSync(process.execPath, [path.join(template, "enter/runtime-package.mjs")], { cwd: root, encoding: "utf8", timeout: 25000 });
  assert.equal(result.status, 2); assert(!result.stderr.includes("SECRET_SUPPLIED_IN_GENERATED_SOURCE"));
  assert(!existsSync(path.join(root, ".enter-runtime/package.json")));
  assert.deepEqual(readdirSync(path.join(root, ".enter-runtime")), []);
  assert.equal(JSON.parse(readFileSync(path.join(root, "wrangler.jsonc"), "utf8")).main, "must-not-run.js");
  const descriptor = JSON.parse(readFileSync(path.join(root, "enter.artifact.json"), "utf8"));
  descriptor["PRIVATE_KEY_MUST_NOT_APPEAR"] = "private value";
  writeFileSync(path.join(root, "enter.artifact.json"), JSON.stringify(descriptor));
  const invalid = spawnSync(process.execPath, [path.join(template, "enter/runtime-package.mjs")], { cwd: root, encoding: "utf8" });
  assert.equal(invalid.status, 2); assert(!invalid.stderr.includes("PRIVATE_KEY_MUST_NOT_APPEAR"));
});

test("unsupported default samples use exit3 marker while genuine runtime failures never do", { timeout: 45000 }, (t) => {
  const { root } = fixture(t);
  const cli = path.join(template, "enter/runtime-seo-run.mjs");
  const unsupported = spawnSync(process.execPath, [cli], { cwd: root, encoding: "utf8" });
  assert.equal(unsupported.status, 3); assert.equal(JSON.parse(unsupported.stderr).code, "RUNTIME_UNAVAILABLE");
  writeFileSync(path.join(root, ".open-next/worker.js"), "export default { fetch() { return new Response('not found', {status:404}); } };\n");
  const failed = spawnSync(process.execPath, [cli, "--paths=/products/public/", "--json"], { cwd: root, encoding: "utf8", timeout: 40000 });
  assert.equal(failed.status, 1, failed.stderr);
  const report = JSON.parse(failed.stdout); assert.equal(report.coverage.status, "unknown"); assert.equal(report.summary.error, 2);
});

test("owned process shutdown targets its own process group only", { timeout: 10000 }, async (t) => {
  const { root } = fixture(t);
  const sibling = startOwnedProcess(process.execPath, ["-e", "setInterval(()=>{},1000)"], { directory: root });
  const owned = startOwnedProcess(process.execPath, ["-e", "setInterval(()=>{},1000)"], { directory: root });
  try { await owned.stop(); assert.equal((await owned.completed).signal, "SIGTERM"); assert.doesNotThrow(() => process.kill(sibling.child.pid, 0)); }
  finally { await sibling.stop(); }
});


test("explicit malformed sample inventories cannot silently select other paths", (t) => {
  const { root, json } = fixture(t);
  for (const paths of [null, false, ""]) {
    json("paths.json", { paths });
    assert.throws(() => runtimeRunOptions(["--paths-file=paths.json"], root), /explicit concrete paths/);
  }
});

test("public asset inventory excludes encoded aliases and private namespaces", () => {
  const paths = ["/%63dn-cgi/internal.js", "/%5fnext/server/private.js", "/cache/data.js", "/internal/data.js", "/.env.js", "/_next/static/runtime.wasm", "/image.apng"];
  assert.deepEqual(publicAssetPaths(paths.map(path => ({ path }))), ["/_next/static/runtime.wasm", "/image.apng"]);
});

test("runtime packaging refuses authenticated request-time routes", (t) => {
  const { root, policy, artifact, json } = fixture(t);
  policy.routes[1].rendering = "ssr"; policy.routes[1].freshness.mode = "request";
  artifact.routes[1].rendering = "ssr";
  json("enter.render.json", policy); json("enter.artifact.json", artifact);
  assert.throws(() => serverBuild(root), /authenticated SSR/);
});
