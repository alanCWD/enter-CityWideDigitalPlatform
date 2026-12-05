import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { createCheckProgress, PROGRESS_MAX_BYTES } from "../lib/seo/progress.mjs";
import { runChecks } from "../lib/seo/report.mjs";
import { originCheck } from "../lib/seo/checks/site.mjs";

function fixture(t) {
  const root = path.join(process.cwd(), ".test-runtime", `seo-progress-${randomUUID()}`);
  mkdirSync(root, { recursive: true }); t.after(() => rmSync(root, { recursive: true, force: true }));
  const scanId = "scan_1", commit = "a".repeat(40), file = `.enter-seo-progress-${scanId}.json`;
  const env = { ENTER_SEO_PROGRESS_FILE: file, ENTER_SEO_SCAN_ID: scanId, ENTER_SEO_COMMIT: commit };
  return { root, env, file: path.join(root, file), read: () => JSON.parse(readFileSync(path.join(root, file), "utf8")) };
}

test("a verified default domain uses the catalogue warning and a manual settings action", () => {
  const ctx = { environment: "production", origin: "https://project.example.test", originSource: "platform" };
  assert.deepEqual(runChecks([], ctx, {}, [originCheck]), []);
  const issues = runChecks([], { ...ctx, defaultDomain: true }, {}, [originCheck]);
  assert.equal(issues[0].rule_id, "site.origin.fallback"); assert.equal(issues[0].level, "warning"); assert.equal(issues[0].action, "domain_settings");
  assert.deepEqual(issues, runChecks([], { ...ctx, defaultDomain: true, published: false, visibility: "private" }, {}, [originCheck]));
});

test("each actual check writes its own receipt before the next check starts", t => {
  const f = fixture(t); const progress = createCheckProgress({ ...f, phase: "build_and_checks", total: 3 });
  const common = { rules: ["meta.title.missing"], applies: { page: true } };
  const checks = [
    { ...common, name: "first", page(page, ctx, artifact, add) { assert.equal(f.read().sequence, 0); add("meta.title.missing"); } },
    { ...common, name: "second", page() { const state = f.read(); assert.equal(state.sequence, 1); assert.equal(state.checks[0].status, "issues"); assert.equal(state.issues[0].rule_id, "meta.title.missing"); } },
    { ...common, name: "skipped", applies: { page: () => "not_applicable" }, page() { assert.fail("A skipped check must not run"); } },
  ];
  runChecks([{ path: "/en/", file: "en/index.html" }], {}, {}, checks, { onCheck: progress.receipt });
  const state = f.read(); assert.equal(state.sequence, 3); assert.equal(state.completed_checks, 2); assert.equal(state.total_checks, 3);
  assert.deepEqual(state.checks.map(check => check.status), ["issues", "passed", "not_applicable"]);
});

test("a crashing invocation remains unassessed and cannot report passing progress", t => {
  const f = fixture(t); const progress = createCheckProgress({ ...f, phase: "build_and_checks", total: 1 });
  assert.throws(() => runChecks([{ path: "/en/" }], {}, {}, [{ name: "crash", rules: ["content.empty"], applies: { page: true }, page() { throw new Error("crash"); } }], { onCheck: progress.receipt }), /crash/);
  assert.equal(f.read().checks[0].status, "unassessed"); assert.equal(f.read().completed_checks, 0);
});

test("resuming browser checks keeps the same scan identity and previous real results", t => {
  const f = fixture(t); const first = createCheckProgress({ ...f, phase: "build_and_checks", total: 2 });
  first.receipt({ check_id: "static:title", status: "passed" });
  const browser = createCheckProgress({ ...f, phase: "build_and_checks", total: 2, resume: true });
  browser.receipt({ check_id: "browser:runtime", status: "issues" }, [{ rule_id: "runtime.js_error", message: "Observed error" }]);
  assert.equal(f.read().completed_checks, 2); assert.equal(f.read().sequence, 2); assert.equal(f.read().checks.length, 2);
  const other = { ...f.read(), scan_id: "foreign" }; writeFileSync(f.file, JSON.stringify(other));
  assert.throws(() => createCheckProgress({ ...f, phase: "build_and_checks", total: 2, resume: true }), /another scan/);
});

test("bounded progress explicitly discloses truncation without truncating the final report contract", t => {
  const f = fixture(t); const progress = createCheckProgress({ ...f, phase: "runtime_checks", total: 300 });
  for (let index = 0; index < 300; index++) progress.receipt({ check_id: `runtime:${index}`, status: "passed", name: "Actual invocation" }, index === 0 ? [{ message: "x".repeat(PROGRESS_MAX_BYTES + 1) }] : []);
  const state = f.read(); assert.equal(state.completed_checks, 300); assert.equal(state.sequence, 300);
  assert.equal(state.truncated, true); assert(statSync(f.file).size <= PROGRESS_MAX_BYTES); assert(state.checks.length <= 256);
});
