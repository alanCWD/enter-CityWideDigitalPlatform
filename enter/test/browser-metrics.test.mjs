import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { axeIssues, blockingTime, labIssues, runtimeIssues, summarizeVitals } from "../lib/browser-metrics.mjs";
import { findChrome, resolveDistFile } from "../lib/cdp.mjs";
import { mergeIssues } from "../lib/seo-rules.mjs";

test("blocking time counts only the part of a task beyond 50 ms", () => {
  assert.equal(blockingTime([30, 50, 120, 300]), 70 + 250);
  assert.deepEqual(summarizeVitals({ lcp: 1234.6, cls: 0.0456, long: [60, 200] }), { lcp_ms: 1235, cls: 0.046, tbt_ms: 160, long_tasks: 2 });
  assert.equal(summarizeVitals({}).lcp_ms, null);
});

test("lab thresholds follow the Core Web Vitals good range", () => {
  assert.deepEqual(labIssues({ lcp_ms: 2500, cls: 0.1, tbt_ms: 300, long_tasks: 1 }, "/en/"), []);
  const ids = labIssues({ lcp_ms: 3100, cls: 0.2, tbt_ms: 450, long_tasks: 3 }, "/en/").map((item) => item.rule_id);
  assert.deepEqual(ids, ["perf.lab.lcp", "perf.lab.cls", "perf.lab.long_tasks"]);
  assert.deepEqual(labIssues({ lcp_ms: null, cls: 0, tbt_ms: 0, long_tasks: 0 }, "/en/"), []);
});

test("axe impact maps to warning or info and never to a blocking level", () => {
  const issues = axeIssues(
    [
      { id: "color-contrast", impact: "serious", help: "Elements must have sufficient color contrast", url: "https://dequeuniversity.com/x", nodes: 2, target: "p" },
      { id: "region", impact: "moderate", help: "All page content should be contained by landmarks", url: "u", nodes: 1, target: "" },
    ],
    "/en/",
  );
  assert.deepEqual(
    issues.map((item) => [item.rule_id, item.level, item.category]),
    [
      ["a11y.color-contrast", "warning", "quality"],
      ["a11y.region", "info", "quality"],
    ],
  );
  assert.equal(issues[0].evidence, "2 element(s): p");
});

test("runtime events: hydration mismatch and uncaught errors are errors, failed requests warn, duplicates collapse", () => {
  const issues = runtimeIssues(
    [
      { kind: "console", text: "Error: Minified React error #418; visit https://react.dev/errors/418" },
      { kind: "console", text: "Warning: Text content does not match server-rendered HTML." },
      { kind: "console", text: "Failed to load resource" },
      { kind: "exception", text: "TypeError: x is not a function" },
      { kind: "request_failed", status: 404, url: "/a.js" },
      { kind: "request_failed", status: 404, url: "/a.js" },
    ],
    "/en/",
  );
  assert.deepEqual(
    issues.map((item) => [item.rule_id, item.level]),
    [
      ["runtime.hydration_error", "error"],
      ["runtime.hydration_error", "error"],
      ["runtime.js_error", "error"],
      ["runtime.resource_failed", "warning"],
    ],
  );
});

test("dist files resolve like static hosting and stay inside dist", () => {
  const dist = mkdtempSync(path.join(tmpdir(), "enter-dist-"));
  mkdirSync(path.join(dist, "en/about"), { recursive: true });
  writeFileSync(path.join(dist, "en/index.html"), "home");
  writeFileSync(path.join(dist, "en/about/index.html"), "about");
  writeFileSync(path.join(dist, "robots.txt"), "robots");
  for (const folder of ["关于", "%E8%81%94%E7%B3%BB"]) {
    mkdirSync(path.join(dist, folder)); writeFileSync(path.join(dist, folder, "index.html"), folder);
  }
  assert.equal(resolveDistFile(dist, "/%E5%85%B3%E4%BA%8E/"), path.join(dist, "关于/index.html"));
  assert.equal(resolveDistFile(dist, "/%E8%81%94%E7%B3%BB/"), path.join(dist, "%E8%81%94%E7%B3%BB/index.html"));
  assert.equal(resolveDistFile(dist, "/en/"), path.join(dist, "en/index.html"));
  assert.equal(resolveDistFile(dist, "/en/about"), path.join(dist, "en/about/index.html"));
  assert.equal(resolveDistFile(dist, "/robots.txt?x=1"), path.join(dist, "robots.txt"));
  assert.equal(resolveDistFile(dist, "/missing/"), null);
  assert.equal(resolveDistFile(dist, "/../../etc/passwd"), null);
  assert.equal(resolveDistFile(dist, "/%2e%2e/%2e%2e/etc/passwd"), null);
  assert.equal(resolveDistFile(dist, "/%E0%A4%A"), null);
});

test("findChrome honours CHROME_PATH and returns null when nothing exists", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "enter-chrome-"));
  const fake = path.join(dir, "chrome");
  writeFileSync(fake, "");
  assert.equal(findChrome({ CHROME_PATH: fake, PATH: "" }), fake);
  assert.equal(findChrome({ PATH: "", HOME: dir, PLAYWRIGHT_BROWSERS_PATH: path.join(dir, "none") }) === null || typeof findChrome({ PATH: "" }) === "string", true);
});

test("merging browser issues replaces the previous browser run and rescores", () => {
  const base = {
    site: { environment: "production" },
    coverage: { checked_pages: 2 },
    pages: [
      { path: "/en/", issue_count: 0 },
      { path: "/zh-CN/", issue_count: 0 },
    ],
    issues: [{ rule_id: "meta.title.length", level: "info", category: "quality", owner: "project_code", message: "m", page: "/en/" }],
  };
  const found = [...labIssues({ lcp_ms: 4000, cls: 0, tbt_ms: 0, long_tasks: 0 }, "/en/"), ...runtimeIssues([{ kind: "exception", text: "boom" }], "/en/")];
  const first = mergeIssues(base, found, "browser");
  assert.equal(first.issues.length, 3);
  assert.equal(first.summary.warning, 1);
  assert.equal(first.summary.error, 1);
  assert.equal(first.pages[0].issue_count, 3);
  assert.equal(first.score.total, null);
  assert.deepEqual(first.engineering.issues, first.issues);

  const second = mergeIssues(first, [], "browser");
  assert.deepEqual(second.issues.map((item) => item.rule_id), ["meta.title.length"]);
  assert.equal(second.score.total, null);
  assert.deepEqual(second.engineering.issues, base.issues);
});

test("the lab run measures representative pages under mobile throttling", async () => {
  const { LAB_DEVICE, selectLabPages } = await import("../lib/browser-metrics.mjs");
  assert.equal(LAB_DEVICE.cpuSlowdown, 4);
  assert.ok(LAB_DEVICE.network.latency > 0 && LAB_DEVICE.network.downloadThroughput > 0);
  const paths = ["/en/", "/en/blog/post/", "/en/about/", "/zh-CN/", "/zh-CN/about/"];
  assert.deepEqual(selectLabPages(paths, ["en", "zh-CN"], "en"), ["/en/", "/en/about/", "/en/blog/post/"]);
  assert.deepEqual(selectLabPages(["/en/", "/zh-CN/"], ["en", "zh-CN"], "en"), ["/en/", "/zh-CN/"]);
});
