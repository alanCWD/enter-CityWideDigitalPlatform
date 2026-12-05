import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer, request as httpRequest } from "node:http";
import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import test from "node:test";
import { pathKey } from "../lib/pages.mjs";
import { canonicalAuditPath } from "../lib/seo/audit-path.mjs";
import { artifactDigest, exactLoopbackUrl, loopbackTransport } from "../lib/seo/audit-network.mjs";
import { AUDIT_VERSIONS, resolveAuditTool, runEngineProcess } from "../lib/seo/audit-runner.mjs";
import { auditScore } from "../lib/seo/audit.mjs";
import { printReport } from "../seo-check.mjs";
import { runRouteAudits, runtimeAuditRoutes } from "../lib/seo/route-audits.mjs";
import { auditRunOptions, runProjectAudit } from "../enter-seo-run.mjs";
import { createCheckProgress } from "../lib/seo/progress.mjs";
import { shortAuditScratchRoot } from "./helpers/audit-scratch.mjs";

function directory(t) { const root = path.resolve(".test-runtime", `audit-${randomUUID()}`); mkdirSync(root, { recursive: true }); t.after(() => rmSync(root, { recursive: true, force: true })); return root; }
async function listen(server, t) { await new Promise(resolve => server.listen(0, "127.0.0.1", resolve)); t.after(() => new Promise(resolve => server.close(resolve))); return `http://127.0.0.1:${server.address().port}`; }

test("transport only connects to the exact authorized loopback origin and removes credentials", async t => {
  const paths = [];
  let foreign = 0;
  const first = createServer((request, response) => {
    paths.push(request.url);
    assert.equal(request.headers.authorization, undefined);
    assert.equal(request.headers.cookie, undefined);
    response.end("local fixture");
  });
  const second = createServer((request, response) => { foreign++; response.end("must not be fetched"); });
  const origin = await listen(first, t), other = await listen(second, t);
  const transport = await loopbackTransport(origin + "/"); t.after(() => transport.close());
  const through = target => new Promise((resolve, reject) => { const req = httpRequest(transport.origin, { path: target, headers: { Authorization: "fixture-only", Cookie: "fixture-only" } }, response => { response.resume(); response.on("end", () => resolve(response.statusCode)); }); req.on("error", reject); req.end(); });
  assert.equal(await through(origin + "/docs/hello%20world?view=summary"), 200);
  assert.equal(await through(other + "/"), 403);
  assert.deepEqual(paths, ["/docs/hello%20world?view=summary"]);
  assert.equal(foreign, 0); assert.equal(transport.stats.blocked, 1);
  for (const url of ["https://127.0.0.1:1234/", "http://localhost:1234/", "http://127.0.0.2:1234/", "http://127.0.0.1:1234/?secret=x", "http://user:pass@127.0.0.1:1234/", "http://127.0.0.1:1234/%2e%2e/", "http://example.invalid/"]) assert.throws(() => exactLoopbackUrl(url), /loopback/);
});

test("engine invocation fixtures are real child processes with bounded logs and timeouts", async t => {
  const root = directory(t), executable = path.join(root, "fixture.mjs");
  writeFileSync(executable, "console.log('x'.repeat(30000)); process.exit(Number(process.argv[2]));");
  const done = await runEngineProcess(executable, ["1"], { directory: root, env: { PATH: process.env.PATH }, timeoutMs: 1000 });
  assert.equal(done.exitCode, 1); assert.equal(done.timedOut, false); assert.equal(readFileSync(path.join(root, "engine.log")).length, 16384);
  writeFileSync(executable, "setInterval(()=>{},1000)");
  const timeout = await runEngineProcess(executable, [], { directory: root, env: { PATH: process.env.PATH }, timeoutMs: 30 });
  assert.equal(timeout.timedOut, true); assert.equal(timeout.exitCode, null);
});

test("missing installed dependencies produce actionable typed failure and cannot reuse an older success", async t => {
  shortAuditScratchRoot(t);
  const root = directory(t); mkdirSync(path.join(root, "dist"));
  writeFileSync(path.join(root, "dist/index.html"), "<!doctype html><html lang=en><title>Fixture</title><body><main><h1>Fixture</h1></main></body></html>");
  const base = { schema_version: 1, scope: "artifact", site: { environment: "production" }, source: { commit: "a".repeat(40) }, pages: [{ path: "/", file: "index.html" }, { path: "/other", file: "other.html" }], issues: [], checks: [], files: {}, summary: { error: 0, blocker: 0, warning: 0, info: 0 }, coverage: { checked_pages: 1 }, score: auditScore(null) };
  writeFileSync(path.join(root, "dist/other.html"), "<title>Other fixture</title>");
  const previousReport = { ...base, score: { total: 100 }, audit: { schema_version: 1, engine: "concat", dimensions: [{ id: "seo", score: 100 }] } };
  writeFileSync(path.join(root, "report.json"), JSON.stringify(previousReport));
  await assert.rejects(runProjectAudit({ root, reportFile: "report.json" }), /Unsupported enter-seo audit/);
  assert.throws(() => printReport(previousReport), /Unsupported enter-seo audit/);
  writeFileSync(path.join(root, "engineering.json"), JSON.stringify(base));
  const previous = { lh: process.env.ENTER_LIGHTHOUSE_BIN, seo: process.env.ENTER_SEOMATOR_BIN };
  process.env.ENTER_LIGHTHOUSE_BIN = path.join(root, "missing-lighthouse"); process.env.ENTER_SEOMATOR_BIN = path.join(root, "missing-seomator");
  try {
    const report = await runProjectAudit({ root, reportFile: "engineering.json", out: "report.json" });
    assert.deepEqual(report.route_audits.map(audit => new URL(audit.url).pathname), ["/other", "/"]);
    assert.deepEqual(report.audit, report.route_audits[0]);
    assert.deepEqual(report.route_audit_failures, []);
    assert.equal(report.audit.schema_version, 2); assert.equal(report.audit.engine, "enter-seo");
    assert.equal(report.audit.method, "enter-seo-lighthouse-seomator-v1"); assert.equal(report.score.method, report.audit.method);
    assert.equal(report.audit.provenance.logical_origin, null);
    assert.equal(report.audit.status, "failed"); assert.deepEqual(report.audit.dimensions, []); assert.equal(report.score.total, null);
    for (const engine of Object.values(report.audit.engines)) { assert.equal(engine.status, "unavailable"); assert.equal(engine.code, "AUDIT_DEPENDENCY_MISSING"); assert.match(engine.message, /install/); }
    assert.equal(report.audit.provenance.artifact_sha256, artifactDigest(path.join(root, "dist")));
    const rerun = await runProjectAudit({ root, reportFile: "report.json", out: "report.json" });
    assert.equal(rerun.audit.status, "failed"); assert.notEqual(rerun.audit.generated_at, report.audit.generated_at);
    assert.equal(JSON.parse(readFileSync(path.join(root, "report.json"))).score.total, null);
    const oldEngineering = { ...base, score: { total: 100 } };
    writeFileSync(path.join(root, "engineering.json"), JSON.stringify(oldEngineering));
    await assert.rejects(runProjectAudit({ root, reportFile: "engineering.json" }), /Expected current enter-seo score metadata/);
  } finally { for (const [key, value] of [["ENTER_LIGHTHOUSE_BIN", previous.lh], ["ENTER_SEOMATOR_BIN", previous.seo]]) if (value === undefined) delete process.env[key]; else process.env[key] = value; }
});

test("actual engine phases preserve real check counts and scan identity", t => {
  const root = directory(t), env = { ENTER_SEO_SCAN_ID: "fixture", ENTER_SEO_COMMIT: "b".repeat(40), ENTER_SEO_PROGRESS_FILE: ".enter-seo-progress-fixture.json" };
  const progress = createCheckProgress({ root, env, phase: "build_and_checks", total: 2 });
  progress.receipt({ check_id: "fixture-check", status: "passed" }); progress.enginePhase("lighthouse", "running"); progress.enginePhase("lighthouse", "completed", "/different/");
  const state = JSON.parse(readFileSync(path.join(root, env.ENTER_SEO_PROGRESS_FILE)));
  assert.equal(state.route_path, "/different/");
  assert.equal(state.completed_checks, 1); assert.equal(state.total_checks, 2); assert.equal(state.sequence, 3); assert.equal(state.phase_status, "completed"); assert.equal(state.commit, env.ENTER_SEO_COMMIT);
});

test("trusted overrides take priority, then pinned image globals, without ancestor project-bin fallback", t => {
  const root = directory(t), globalBin = path.join(root, "global/bin"), packageRoot = path.join(root, "global/packages/lighthouse");
  mkdirSync(globalBin, { recursive: true }); mkdirSync(path.join(packageRoot, "cli"), { recursive: true });
  const executable = path.join(packageRoot, "cli/index.js"); writeFileSync(executable, "// Resolver fixture only; never an engine report.\n");
  writeFileSync(path.join(packageRoot, "package.json"), JSON.stringify({ name: "lighthouse", version: AUDIT_VERSIONS.lighthouse }));
  symlinkSync(executable, path.join(globalBin, "lighthouse"));
  assert.equal(resolveAuditTool("lighthouse", { PATH: globalBin }).executable, executable);
  writeFileSync(path.join(packageRoot, "package.json"), JSON.stringify({ name: "lighthouse", version: "1.0.0" }));
  assert.throws(() => resolveAuditTool("lighthouse", { PATH: globalBin, ENTER_LIGHTHOUSE_BIN: executable }), { code: "AUDIT_DEPENDENCY_VERSION" });
  assert.equal(resolveAuditTool("lighthouse", { PATH: globalBin }).version, AUDIT_VERSIONS.lighthouse);
});

test("installed metadata resolves pinned engines; CLI accepts no network-install flags", () => {
  for (const engine of ["lighthouse", "seomator"]) assert.equal(resolveAuditTool(engine).version, AUDIT_VERSIONS[engine]);
  assert.deepEqual(auditRunOptions(["--project-root", "/fixture", "--timeout-ms=1000", "--progress"]), { "project-root": "/fixture", "timeout-ms": "1000", progress: true });
  assert.throws(() => auditRunOptions(["--install-latest"]), /Usage/);
  const manifest = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url)));
  assert.equal(manifest.devDependencies.lighthouse, "12.8.2"); assert.equal(manifest.devDependencies["@seomator/seo-audit"], "3.0.1");
  const result = spawnSync(process.execPath, ["--check", new URL("../lib/seo/audit-preload.mjs", import.meta.url).pathname]); assert.equal(result.status, 0);
});

test("route results preserve individual measurements through a setup failure and a shared deadline", async t => {
  let clock = Date.now();
  t.mock.method(Date, "now", () => clock);
  const target = "http://127.0.0.1:9090", attempts = [];
  const report = { schema_version: 1, scope: "artifact", site: {}, score: auditScore(null) };
  const result = await runRouteAudits({ report, target, paths: ["/broken", "/first", "/second", "/remaining"], budgetMs: 2000 }, async ({ url }) => {
    const pathname = new URL(url).pathname;
    attempts.push(pathname);
    if (pathname === "/broken") throw new Error("setup fixture failure");
    if (pathname === "/second") clock += 2000;
    return { schema_version: 2, engine: "enter-seo", method: "enter-seo-lighthouse-seomator-v1", scope: "url", device: "desktop", url,
      status: "partial", dimensions: [{ id: "performance", score: pathname === "/first" ? 88 : 54 }], coverage: { sampled_urls: [url] },
      provenance: { transport: "exact-loopback", transport_origin: target, logical_origin: null, logical_origin_source: "unassessed",
        network_mapping: "exact-loopback-v1", public_tls: "unassessed", public_cdn: "unassessed" } };
  });
  assert.deepEqual(attempts, ["/broken", "/first", "/second"]);
  assert.deepEqual(result.route_audits.map(audit => [new URL(audit.url).pathname, audit.dimensions[0].score]), [["/first", 88], ["/second", 54]]);
  assert.equal(result.audit, result.route_audits[0]);
  assert.deepEqual(result.route_audit_failures.map(failure => failure.path), ["/broken", "/remaining"]);
  assert.match(result.route_audit_failures[1].reason, /time budget/);
});

test("an expired host command deadline reports every pending route without carrying old scores", async t => {
  const previous = process.env.ENTER_SEO_ROUTE_DEADLINE_MS;
  process.env.ENTER_SEO_ROUTE_DEADLINE_MS = "1";
  t.after(() => { if (previous === undefined) delete process.env.ENTER_SEO_ROUTE_DEADLINE_MS; else process.env.ENTER_SEO_ROUTE_DEADLINE_MS = previous; });
  const report = { scope: "artifact", audit: { previous: true }, route_audits: [{ previous: true }] };
  const result = await runRouteAudits({ report, target: "http://127.0.0.1:8080", paths: ["/", "/other/"] }, () => assert.fail("expired host deadline must not launch engines"));
  assert.deepEqual(result.route_audits, []);
  assert.deepEqual(result.route_audit_failures.map(item => item.path), ["/", "/other/"]);
  assert.equal(result.audit, undefined);
  assert.equal(result.score.total, null);
});

test("runtime scoring requires a successful document response for its exact route", () => {
  const routes = runtimeAuditRoutes([
    { path: "/redirect/", agent: "document", status: "checked", http_status: 302 },
    { path: "/redirect/", agent: "link-preview", status: "checked", http_status: 200 },
    { path: "/good/", agent: "document", status: "checked", http_status: 200 },
  ]);
  assert.deepEqual(routes.paths, ["/good/"]);
  assert.deepEqual(routes.failures, [{ path: "/redirect/", reason: "Runtime document returned HTTP 302" }]);
});

test("Unicode inventory paths and engine URLs share one exact canonical UTF-8 spelling", () => {
  const canonical = "/%E5%85%B3%E4%BA%8E/";
  assert.equal(canonicalAuditPath("/关于/"), canonical);
  assert.equal(canonicalAuditPath(canonical), canonical);
  assert.equal(pathKey("/关于/"), pathKey(canonical));
  assert.equal(exactLoopbackUrl("http://127.0.0.1:9080" + canonical).pathname, canonical);
  assert.equal(exactLoopbackUrl("http://127.0.0.1:9080/关于/").pathname, canonical);
  assert.notEqual(canonicalAuditPath("/é/"), canonicalAuditPath("/e\u0301/"));
  assert.notEqual(canonicalAuditPath("/关于"), canonical);
  for (const path of ["/%2E/", "/a%2Fb/", "/%5C/", "/%25/", "/%C0%AF/", "/%c3%a9/", "/关%E4%BA%8E/", "/{x}/", "/a b/", "/a//b/"]) {
    assert.throws(() => canonicalAuditPath(path), { code: "AUDIT_TARGET_INVALID" });
  }
});
