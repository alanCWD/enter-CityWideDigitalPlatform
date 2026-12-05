import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { checkRuntime, trustedLocalTarget, validateRuntimePaths, RUNTIME_LIMITS } from "../lib/runtime-seo.mjs";
import { unassessedRuntimeReport } from "../lib/runtime-report.mjs";
import { loadSiteContext } from "../lib/site-context.mjs";

const template = fileURLToPath(new URL("../../", import.meta.url));
const healthy = '<html lang="en"><head><title>Fresh public catalogue product</title><meta name="description" content="A fresh public catalogue product with a detailed request-time description for local runtime checks."><meta name="robots" content="noindex"><meta property="og:title" content="Fresh public catalogue product"><meta property="og:description" content="A request-time description."><meta name="twitter:title" content="Fresh public catalogue product"><meta name="twitter:description" content="A request-time description."><meta name="twitter:card" content="summary"></head><body><main><h1>A public product</h1><p>Fresh public request-time body.</p></main></body></html>';
function fixture(t) {
  const scratch = path.resolve(".test-runtime"); mkdirSync(scratch, { recursive: true });
  const root = mkdtempSync(path.join(scratch, "runtime-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, ".open-next/assets"), { recursive: true });
  mkdirSync(path.join(root, ".next"));
  writeFileSync(path.join(root, ".open-next/worker.js"), "export default {};\n");
  writeFileSync(path.join(root, ".next/BUILD_ID"), "local-build");
  const route = (extra = {}) => ({ path: "/products/[id]/", rendering: "ssr", seo: true, access: "public", freshness: { mode: "request" }, reason: "Fresh public product.", ...extra });
  const policy = { schema_version: 1, deployment: "server", visibility: "mixed", seo: true, reason: "Test local Worker.", routes: [route(), route({ path: "/private/", seo: false, access: "authenticated" })] };
  const artifact = { schema_version: 1, kind: "server", adapter: "opennext", runtime: "cloudflare-workers", assets: ".open-next/assets", entry: ".open-next/worker.js", routes: [{ id: "product", path: "/products/[id]/", rendering: "ssr" }, { id: "private", path: "/private/", rendering: "ssr" }] };
  for (const [filename, value] of Object.entries({ "enter.render.json": policy, "enter.artifact.json": artifact, "seo.config.json": { site: { name: "Catalogue" }, indexing: "index" }, "i18n.config.json": { fallbackLng: "en", languages: [{ code: "en" }] } })) writeFileSync(path.join(root, filename), `${JSON.stringify(value, null, 2)}\n`);
  return { root, policy, artifact };
}
async function localServer(t, handler) {
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  return `http://127.0.0.1:${server.address().port}`;
}

test("runtime checks use the returned root HTML to identify a registered content home", async t => {
  const { root, policy, artifact } = fixture(t);
  policy.routes[0].path = "/";
  artifact.routes[0].path = "/";
  writeFileSync(path.join(root, "enter.render.json"), JSON.stringify(policy));
  writeFileSync(path.join(root, "enter.artifact.json"), JSON.stringify(artifact));
  let marker = '<meta name="enter-route" content="home">';
  const url = await localServer(t, (_, response) => {
    response.setHeader("Content-Type", "text/html");
    response.end(`<html lang="en"><head><title>Studio</title>${marker}</head><body><main><h1>Studio</h1></main></body></html>`);
  });
  const scan = () => checkRuntime({ root, url, source: "local-workerd", paths: ["/"] });
  const registered = await scan();
  assert(registered.issues.some(issue => issue.page === "/" && issue.rule_id === "meta.og.incomplete"));
  assert.equal(registered.pages[0].route_id, "home");

  marker = "";
  const selector = await scan();
  assert(!selector.issues.some(issue => issue.rule_id === "meta.og.incomplete"));
  assert(selector.checks.some(check => check.name === "open-graph" && check.page === "/" && check.reason === "language_entry_page"));
});

test("the language entry page is exempt from link-preview social metadata", async t => {
  const { root, policy, artifact } = fixture(t);
  policy.routes[0].path = "/";
  artifact.routes[0].path = "/";
  writeFileSync(path.join(root, "enter.render.json"), JSON.stringify(policy));
  writeFileSync(path.join(root, "enter.artifact.json"), JSON.stringify(artifact));
  let marker = "";
  const url = await localServer(t, (_, response) => {
    response.setHeader("Content-Type", "text/html");
    response.end(`<html lang="en"><head><title>Studio</title><meta name="description" content="Choose a language.">${marker}</head><body><main><h1>Studio</h1></main></body></html>`);
  });
  const scan = () => checkRuntime({ root, url, source: "local-workerd", paths: ["/"] });
  const social = report => report.checks.find(check => check.name === "runtime-social" && check.page === "/");

  const selector = await scan();
  assert(!selector.issues.some(issue => issue.rule_id === "runtime.social.incomplete"));
  assert.equal(social(selector).status, "not_applicable");
  assert.equal(social(selector).reason, "language_entry_page");

  marker = '<meta name="enter-route" content="home">';
  const registered = await scan();
  assert(registered.issues.some(issue => issue.page === "/" && issue.rule_id === "runtime.social.incomplete"));
  assert.equal(social(registered).status, "issues");
});

test("runtime progress contains actual same-scan receipts before the next response is requested", async t => {
  const { root } = fixture(t); const scan = "runtime_progress", commit = "a".repeat(40), filename = `.enter-seo-progress-${scan}.json`;
  const values = { ENTER_SEO_PROGRESS_FILE: filename, ENTER_SEO_SCAN_ID: scan, ENTER_SEO_COMMIT: commit };
  const previous = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]])); Object.assign(process.env, values);
  t.after(() => { for (const [key, value] of Object.entries(previous)) if (value === undefined) delete process.env[key]; else process.env[key] = value; });
  let observedDocument = false;
  const url = await localServer(t, (req, res) => {
    if (req.headers["user-agent"] === "Twitterbot/1.0") {
      const progress = JSON.parse(readFileSync(path.join(root, filename), "utf8"));
      observedDocument = progress.checks.some(check => check.agent === "document" && check.status === "passed");
      assert.equal(progress.scan_id, scan); assert.equal(progress.commit, commit); assert(!JSON.stringify(progress).includes("/private/"));
    }
    res.writeHead(200, { "Content-Type": "text/html" }); res.end(healthy.replace("<head>", '<head><meta name="enter-page-name" content="Product detail">'));
  });
  const report = await checkRuntime({ root, url, source: "local-workerd", paths: ["/private/", "/products/observed/"] });
  assert.equal(observedDocument, true); assert.equal(report.pages[0].page_name, "Product detail");
  const progress = JSON.parse(readFileSync(path.join(root, filename), "utf8"));
  assert(progress.completed_checks > 0); assert.equal(progress.stage, "runtime_checks"); assert.equal(report.score.total, null);
});

test("runtime targets require explicit loopback trust and bounded concrete paths", () => {
  for (const url of ["https://example.com", "http://localhost:8787", "http://127.0.0.1:8787/private", "http://x:y@127.0.0.1:8787", "http://127.0.0.1:8787/?x=y"]) assert.throws(() => trustedLocalTarget(url, "local-workerd"), /loopback/);
  assert.throws(() => trustedLocalTarget("http://127.0.0.1:8787", "public-origin"), /source=local-workerd/);
  for (const paths of [[], Array(17).fill("/"), ["/a", "/a/"], ["/products/[id]/"], ["/../private"], ["https://example.com"]]) assert.throws(() => validateRuntimePaths(paths));
});

test("private URLs are excluded before requests; public samples retain unknown dynamic coverage", async (t) => {
  const { root } = fixture(t);
  const requests = [];
  const url = await localServer(t, (req, res) => { requests.push({ path: req.url, agent: req.headers["user-agent"], cookie: req.headers.cookie }); res.writeHead(200, { "Content-Type": "text/html", "X-Robots-Tag": "noindex" }); res.end(healthy); });
  const report = await checkRuntime({ root, url, source: "local-workerd", paths: ["/private/", "/unknown/", "/products/new/"] });
  assert.equal(requests.length, 2);
  assert(requests.every((request) => request.path === "/products/new/" && !request.cookie));
  assert(requests.some((request) => request.agent === "Twitterbot/1.0"));
  assert.equal(report.coverage.excluded_paths, 2);
  assert.equal(report.coverage.checked_pages, 1);
  assert.equal(report.coverage.status, "partial");
  assert.equal(report.coverage.coverage_complete, false);
  assert.match(report.coverage.unassessed_routes[0].reason, /parameter space is unknown/);
  assert.equal(report.score.total, null);
  assert.equal(report.provenance.build_id, "local-build");
  assert.equal(report.provenance.target, url);
  for (const [field, filename] of [["descriptor_sha256", "enter.artifact.json"], ["policy_sha256", "enter.render.json"]]) assert.equal(report.provenance[field], createHash("sha256").update(readFileSync(path.join(root, filename))).digest("hex"));
  assert(!JSON.stringify(report).includes("/private/"));
  assert.equal(report.summary.error, 0);
});

test("shared metadata rules catch missing metadata and raw keys in actual response HTML", async (t) => {
  const { root } = fixture(t);
  const url = await localServer(t, (req, res) => { res.writeHead(200, { "Content-Type": "text/html" }); res.end(healthy.replace(/<title>.*?<\/title>/, "").replace('content="A request-time description."', 'content="seo.product.description"')); });
  const report = await checkRuntime({ root, url, source: "local-workerd", paths: ["/products/bad/"] });
  assert(report.issues.some((issue) => issue.rule_id === "meta.title.missing"));
  assert(report.issues.some((issue) => issue.rule_id === "content.untranslated_key"));
  assert(report.issues.some((issue) => issue.rule_id === "runtime.social.incomplete" && issue.agent === "link-preview"));
});

test("redirects, non-200 and oversized bodies remain unassessed without following links", async (t) => {
  const { root } = fixture(t);
  const seen = [];
  const url = await localServer(t, (req, res) => {
    seen.push(req.url);
    if (req.url.includes("redirect")) { res.writeHead(302, { Location: "/private/" }); res.end(); }
    else if (req.url.includes("missing")) { res.writeHead(404); res.end("not found"); }
    else { res.writeHead(200, { "Content-Type": "text/html" }); res.end("x".repeat(RUNTIME_LIMITS.response_bytes + 1)); }
  });
  const paths = ["/products/redirect/", "/products/missing/", "/products/large/"];
  const report = await checkRuntime({ root, url, source: "local-workerd", paths });
  assert.deepEqual(report.coverage.sampled_urls, paths);
  assert.deepEqual(report.pages, []);
  assert.equal(seen.length, 6);
  assert(!seen.includes("/private/"));
  assert.equal(report.coverage.checked_pages, 0);
  assert.equal(report.coverage.status, "unknown");
  assert.equal(report.summary.error, 6);
  assert(report.samples.every((sample) => sample.status === "unassessed"));
});

test("server seo:check cannot score an empty static directory or stale export as 100", (t) => {
  const { root, artifact } = fixture(t);
  mkdirSync(path.join(root, "dist")); writeFileSync(path.join(root, "dist/index.html"), healthy);
  const report = unassessedRuntimeReport(root, artifact, loadSiteContext({ root }));
  assert.equal(report.score.total, null);
  const result = spawnSync(process.execPath, [path.join(template, "enter/seo-check.mjs"), "--json", "--strict"], { cwd: root, env: { ...process.env, ENTER_SITE_ENV: "preview" }, encoding: "utf8" });
  assert.equal(result.status, 1, result.stderr);
  const emitted = JSON.parse(result.stdout);
  assert.equal(emitted.scope, "runtime");
  assert.equal(emitted.score.total, null);
  assert.equal(emitted.coverage.checked_pages, 0);
  assert.equal(JSON.parse(readFileSync(path.join(root, "reports/seo/report.json"), "utf8")).score.total, null);
});


test("runtime metadata checks compare the complete sample set per user agent", async (t) => {
  const { root } = fixture(t);
  const url = await localServer(t, (_req, res) => res.writeHead(200, { "Content-Type": "text/html" }).end(healthy.replace('content="noindex"', 'content="index"')));
  const report = await checkRuntime({ root, url, source: "local-workerd", paths: ["/products/one/", "/products/two/"] });
  assert.equal(report.issues.filter(issue => issue.rule_id === "meta.title.duplicate").length, 4);
  assert.equal(report.issues.filter(issue => issue.rule_id === "meta.description.duplicate").length, 4);
});


test("runtime provenance rejects symlinked build IDs before reading them", t => {
  const { root, artifact } = fixture(t);
  rmSync(path.join(root, ".next/BUILD_ID"));
  writeFileSync(path.join(root, "outside-id"), "outside");
  symlinkSync(path.join(root, "outside-id"), path.join(root, ".next/BUILD_ID"));
  assert.throws(() => unassessedRuntimeReport(root, artifact, loadSiteContext({ root })), /symlink|regular/);
});

test("exhausting the total byte budget prevents further network requests", async t => {
  const { root } = fixture(t); let requests = 0;
  const html = healthy.padEnd(RUNTIME_LIMITS.response_bytes, " ");
  const url = await localServer(t, (_req, res) => { requests++; res.writeHead(200, { "Content-Type": "text/html" }).end(html); });
  const report = await checkRuntime({ root, url, source: "local-workerd", paths: Array.from({ length: 9 }, (_, i) => `/products/${i}/`) });
  assert.equal(requests, 16); assert.equal(report.coverage.body_bytes, RUNTIME_LIMITS.total_bytes);
  assert.equal(report.samples.filter(sample => sample.status === "unassessed").length, 2);
});

test("invalid JSON-LD values remain local findings while other runtime pages are checked", async t => {
  const { root } = fixture(t);
  const url = await localServer(t, (req, res) => { res.writeHead(200, { "Content-Type": "text/html" }); res.end(healthy.replace("</head>", '<script type="application/ld+json">null</script></head>')); });
  const report = await checkRuntime({ root, url, source: "local-workerd", paths: ["/products/one/", "/products/two/"] });
  assert.equal(report.coverage.checked_pages, 2);
  assert.equal(report.samples.length, 4);
  assert.equal(report.issues.filter(issue => issue.rule_id === "structured_data.type_missing").length, 4);
});


test("runtime observations use built files and actual independent sharing metadata with honest per-agent checks", async t => {
  const { root } = fixture(t);
  writeFileSync(path.join(root, ".open-next/assets/robots.txt"), "User-Agent: *\nDisallow: /private/\n");
  const url = await localServer(t, (req, res) => {
    const html = healthy.replace('property="og:title" content="Fresh public catalogue product"', 'property="og:title" content="Independent sharing title"');
    const document = req.url === "/products/current/"
      ? html.replace("</head>", '<meta property="og:site_name" content="Runtime Catalogue &amp; Gallery"></head>')
      : html;
    res.writeHead(200, { "Content-Type": "text/html" }).end(document);
  });
  const report = await checkRuntime({ root, url, source: "local-workerd", paths: ["/products/current/", "/products/other/"] });
  const page = report.pages.find(item => item.path === "/products/current/");
  assert.equal(page.title, "Fresh public catalogue product");
  assert.equal(page.og_title, "Independent sharing title");
  assert.equal(page.og_description, "A request-time description.");
  assert.equal(page.og_site_name, "Runtime Catalogue & Gallery");
  assert.equal(report.pages.find(item => item.path === "/products/other/").og_site_name, null);
  assert.equal(report.files.sitemap.present, false); assert.equal(report.files.robots.content, "User-Agent: *\nDisallow: /private/\n");
  assert(report.checks.filter(check => check.name === "canonical").every(check => check.status === "not_applicable"));
  assert(report.checks.some(check => check.name === "runtime-social" && check.agent === "link-preview" && check.status === "passed"));
  assert(report.checks.some(check => check.name === "markdown" && check.status === "unassessed"));
  assert(report.checks.filter(check => check.source === "browser").every(check => check.status === "unassessed"));
  assert.equal(new Set(report.checks.map(check => check.check_id)).size, report.checks.length);
});
