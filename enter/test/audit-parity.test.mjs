import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { aggregateSeomator, attachAudit, buildClearAggregation, CONCAT_REFERENCE_COMMIT, auditScore, mergeSeomatorIntoPc, normalizeAuditScore, scoreFromRuleCounts } from "../lib/seo/audit.mjs";
import { concatFixtures } from "./fixtures/concat-inputs.mjs";

const oracle = JSON.parse(readFileSync(new URL("./fixtures/concat-reference.json", import.meta.url), "utf8"));
const fixtures = concatFixtures();
for (const fixture of fixtures) test(`Concat parity: ${fixture.name}`, () => {
  const expected = oracle.cases.find(item => item.name === fixture.name);
  const originalPc = structuredClone(fixture.pc), originalRaw = structuredClone(fixture.seomator);
  const final = aggregateSeomator(fixture.seomator, { sourceReport: "seomator.json", exitCode: 1 });
  assert.deepEqual(final, expected.final);
  const merged = mergeSeomatorIntoPc(fixture.pc, final);
  assert.deepEqual(merged, expected.merged);
  assert.deepEqual(buildClearAggregation(merged), expected.clear);
  assert.deepEqual(buildClearAggregation(fixture.pc), expected.filter_only);
  assert.deepEqual(fixture.pc, originalPc); assert.deepEqual(fixture.seomator, originalRaw);
  for (const id of ["performance", "best-practices", "accessibility"]) assert.deepEqual(merged.categories[id], fixture.pc.categories[id]);
  for (const [id, value] of Object.entries(fixture.pc.audits)) if (!expected.final.issues_by_group.seo.errors.concat(expected.final.issues_by_group.seo.warnings, expected.final.issues_by_group.seo.passes).some(item => item.id === id)) assert.deepEqual(merged.audits[id], value);
});

test("actual original frozen scripts reproduce every committed oracle output", { skip: !existsSync(process.env.CONCAT_REFERENCE_ROOT || path.resolve("../concat/.git")) }, t => {
  const directory = path.resolve(".test-runtime", `concat-oracle-${randomUUID()}`); mkdirSync(directory, { recursive: true }); t.after(() => rmSync(directory, { recursive: true, force: true }));
  const reference = process.env.CONCAT_REFERENCE_ROOT || path.resolve("../concat");
  const result = spawnSync("python3", [new URL("./fixtures/concat-reference.py", import.meta.url).pathname, reference, directory], { input: JSON.stringify(fixtures), encoding: "utf8", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" }, maxBuffer: 8 * 1024 * 1024 });
  assert.equal(result.status, 0, result.stderr); assert.deepEqual(JSON.parse(result.stdout), oracle); assert.equal(oracle.reference_commit, CONCAT_REFERENCE_COMMIT);
  assert.equal(Object.keys(oracle.source_sha256).length, 7);
});

test("enter-seo uses the measured SEO dimension for a static total and reports runtime dimensions individually", () => {
  assert.equal(scoreFromRuleCounts(1, 2, 3), -1 / 3); assert.equal(scoreFromRuleCounts(0, 0, 0), null);
  assert.equal(normalizeAuditScore(-1), 0); assert.equal(normalizeAuditScore(2), 100);
  const origin = "https://fixture.example.test", url = origin + "/en/";
  const audit = { schema_version: 2, engine: "enter-seo", method: "enter-seo-lighthouse-seomator-v1", scope: "url", device: "desktop", url,
    coverage: { sampled_urls: [url] }, provenance: { transport: "exact-loopback", transport_origin: "http://127.0.0.1:9999",
      logical_origin: origin, logical_origin_source: "host-site-origin", network_mapping: "verified-origin-to-owned-loopback-v1", public_tls: "unassessed", public_cdn: "unassessed" },
    dimensions: [{ id: "seo", score: 98 }, { id: "performance", score: 1 }] };
  assert.equal(auditScore(audit).total, 98); assert.equal(auditScore(audit, "runtime").total, null);
  const missing = auditScore(null); assert.equal(missing.total, null);
  assert.deepEqual(Object.values(missing.categories).map(category => [category.weight, category.score, category.evaluated]), Array.from({ length: 4 }, () => [100, null, false]));
  const engineering = { schema_version: 1, scope: "artifact", site: { environment: "production" }, score: missing, pages: [{ path: "/en/" }], issues: [{ rule_id: "content.empty" }], checks: [{ status: "issues" }], files: { robots: { present: true } }, summary: { blocker: 1 } };
  const report = attachAudit(engineering, audit);
  assert.equal(report.score.total, 98); assert.equal(report.engineering.score, undefined);
  assert.throws(() => auditScore({ ...audit, schema_version: 1 }), /Unsupported enter-seo audit/);
  const incomplete = structuredClone(audit); delete incomplete.provenance.logical_origin;
  assert.throws(() => auditScore(incomplete), /Incomplete enter-seo audit provenance/);
  for (const key of ["pages", "issues", "checks", "files"]) assert.deepEqual(report[key], engineering[key]);
});
