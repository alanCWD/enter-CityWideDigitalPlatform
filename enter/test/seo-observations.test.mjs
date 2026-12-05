import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { checkArtifact, runChecks } from "../lib/seo/report.mjs";
import { CHECKS } from "../lib/seo/checks/index.mjs";
import { observeSiteFiles, SITE_FILE_MAX_BYTES } from "../lib/seo/site-files.mjs";
import { browserAssessment } from "../lib/browser-metrics.mjs";

function directory(t) {
  const root = mkdtempSync(path.join(tmpdir(), "seo-observations-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
const ctx = { environment: "production", origin: "https://example.test", originSource: "platform", languages: ["en"], indexable: true, ai: { llms_txt: true } };

test("built files distinguish missing, empty, UTF-8 capped prefixes and invalid file types", t => {
  const root = directory(t);
  assert.deepEqual(observeSiteFiles(root).sitemap, { name: "sitemap.xml", present: false, bytes: 0, truncated: false, content: null });
  writeFileSync(path.join(root, "robots.txt"), "");
  assert.deepEqual(observeSiteFiles(root).robots, { name: "robots.txt", present: true, bytes: 0, truncated: false, content: "" });
  writeFileSync(path.join(root, "robots.txt"), "\ufeffUser-Agent: *");
  assert.equal(Buffer.byteLength(observeSiteFiles(root).robots.content), observeSiteFiles(root).robots.bytes, "UTF-8 BOM remains part of the observed bytes");
  const text = "a".repeat(SITE_FILE_MAX_BYTES - 1) + "中文";
  writeFileSync(path.join(root, "sitemap.xml"), text);
  const file = observeSiteFiles(root).sitemap;
  assert.equal(file.bytes, Buffer.byteLength(text)); assert.equal(file.truncated, true);
  assert.equal(file.content, "a".repeat(SITE_FILE_MAX_BYTES - 1));
  rmSync(path.join(root, "sitemap.xml"));
  symlinkSync(path.join(root, "robots.txt"), path.join(root, "sitemap.xml"));
  assert.throws(() => observeSiteFiles(root), /regular file/);
  rmSync(path.join(root, "sitemap.xml")); mkdirSync(path.join(root, "sitemap.xml"));
  assert.throws(() => observeSiteFiles(root), /regular file/);
});

test("artifact observations keep independent Open Graph values and explicit check execution status", t => {
  const root = directory(t); mkdirSync(path.join(root, "en"));
  writeFileSync(path.join(root, "en/index.html"), '<html lang="en"><head><title>Search title</title><meta name="enter-page-name" content="Home page"><meta name="robots" content="noindex"><meta property="og:title" content="Share title"><meta property="og:description" content="Share description"></head><body><main><h1>Content</h1></main></body></html>');
  writeFileSync(path.join(root, "robots.txt"), "User-Agent: *\nDisallow: /\n");
  const report = checkArtifact(root, ctx), page = report.pages[0];
  assert.equal(page.page_name, "Home page");
  assert.equal(page.path, "/en/");
  assert.equal(page.title, "Search title"); assert.equal(page.og_title, "Share title"); assert.equal(page.og_description, "Share description");
  assert.equal(report.files.robots.content, "User-Agent: *\nDisallow: /\n");
  const checks = report.checks.filter(check => check.page === "/en/");
  assert.equal(checks.find(check => check.name === "canonical").status, "not_applicable");
  assert.equal(checks.find(check => check.name === "canonical").reason, "page_not_indexable");
  assert.equal(checks.find(check => check.name === "title").status, "passed");
  assert.equal(checks.find(check => check.name === "description").status, "issues");
  assert.equal(checks.find(check => check.name === "structured-data").status, "not_applicable");
  assert(checks.filter(check => check.source === "browser").every(check => check.status === "unassessed"));
  assert.equal(new Set(report.checks.map(check => check.check_id)).size, report.checks.length);
  for (const check of CHECKS) for (const scope of ["page", "site"]) if (check[scope]) assert.notEqual(check.applies[scope], undefined, `${check.name} ${scope}`);
});

test("static page observations report each document's Open Graph site name and missing tag", t => {
  const root = directory(t);
  writeFileSync(path.join(root, "index.html"), '<html lang="en"><head><title>Home</title><meta property="og:site_name" content="Studio &amp; Garden"></head><body><h1>Home</h1></body></html>');
  mkdirSync(path.join(root, "about"));
  writeFileSync(path.join(root, "about/index.html"), '<html lang="en"><head><title>About</title><meta property="og:site_name" content="About Studio"></head><body><h1>About</h1></body></html>');
  mkdirSync(path.join(root, "contact"));
  writeFileSync(path.join(root, "contact/index.html"), '<html lang="en"><head><title>Contact</title></head><body><h1>Contact</h1></body></html>');
  const report = checkArtifact(root, ctx);

  assert.equal(report.pages.find(page => page.path === "/").og_site_name, "Studio & Garden");
  assert.equal(report.pages.find(page => page.path === "/about/").og_site_name, "About Studio");
  assert.equal(report.pages.find(page => page.path === "/contact/").og_site_name, null);
});

test("skipped, undeclared and crashing checks cannot manufacture passing receipts", () => {
  let calls = 0; const evaluations = [];
  const base = { name: "fixture", rules: ["content.empty"], page() { calls++; } };
  runChecks([{ path: "/en/" }], ctx, {}, [{ ...base, applies: { page: () => "fixture_not_applicable" } }], { evaluations });
  assert.equal(calls, 0); assert.equal(evaluations[0].status, "not_applicable");
  runChecks([{ path: "/en/" }], ctx, {}, [base], { evaluations });
  assert.equal(calls, 1); assert.equal(evaluations[1].status, "unassessed");
  assert.throws(() => runChecks([{ path: "/en/" }], ctx, {}, [{ ...base, applies: { page: true }, page() { throw new Error("collector crashed"); } }], { evaluations }), /collector crashed/);
  assert.equal(evaluations.at(-1).status, "unassessed"); assert.equal(evaluations.at(-1).reason, "check_execution_failed");
});

test("browser receipts distinguish a completed clean invocation from missing lab and incomplete axe coverage", () => {
  const data = { vitals: { lcp_ms: 1000, cls: 0, tbt_ms: 0, long_tasks: 0 }, accessibility: { violations: [], rules: ["a11y.fixture"], incomplete: 0 }, observed: ["largest-contentful-paint", "layout-shift", "longtask"], events: [] };
  assert(browserAssessment("/en/", data, true).checks.every(check => check.status === "passed"));
  const partial = browserAssessment("/en/", { ...data, accessibility: { ...data.accessibility, incomplete: 1 }, observed: [] }, true);
  assert.equal(partial.checks[0].status, "unassessed"); assert.equal(partial.checks[2].status, "unassessed");
  assert.equal(browserAssessment("/en/", { ...data, vitals: null }, false).checks[2].reason, "not_selected_for_lab");
  const broken = browserAssessment("/en/", { ...data, events: [{ kind: "exception", text: "hydration mismatch" }] }, true);
  assert.equal(broken.checks[1].status, "issues"); assert.deepEqual(broken.checks[1].issue_rule_ids, ["runtime.hydration_error"]);
});
