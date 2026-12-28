import path from "node:path";
import { realpathSync } from "node:fs";
import { isMain } from "./lib/cli.mjs";
import { readArtifact, validateBuiltArtifact } from "./lib/artifact.mjs";
import { loadRenderPolicy } from "./lib/render-policy.mjs";
import { renderPolicyAllowsSeo } from "./lib/render-policy-values.mjs";
import { checkArtifact } from "./lib/seo/report.mjs";
import { loadSiteContext } from "./lib/site-context.mjs";
import { serveDist } from "./lib/cdp.mjs";
import { containedPath, regularBytes, sha256, writeContainedFile } from "./lib/runtime-files.mjs";
import { parseStrictJson } from "./lib/strict-json.mjs";
import { requireCurrentReport } from "./lib/seo/audit.mjs";
import { artifactDigest, exactLoopbackUrl, verifiedLogicalOrigin } from "./lib/seo/audit-network.mjs";
import { ROUTE_REPORT_BYTES, runRouteAudits, runtimeAuditRoutes } from "./lib/seo/route-audits.mjs";
import { deferredRoute, resumeBatch, STATIC_BATCH_SIZE, staticAuditPlan } from "./lib/seo/static-batches.mjs";
import { listPages } from "./lib/pages.mjs";
import { discoverRoutes } from "./lib/seo/route-inventory.mjs";
import { pageBudget, PAGE_TIMEOUT_MS } from "./lib/seo/page-budget.mjs";
import { checkClientAccess } from "./lib/seo/client-check.mjs";
import { publication, preparePublishedRoutes } from "./lib/seo/published-routes.mjs";
import { printReport } from "./seo-check.mjs";
import { cliCancellation } from "./lib/runtime-process.mjs";

export function auditRunOptions(argv) {
  const options = {};
  const values = ["project-root", "url", "report", "out", "output-dir", "timeout-ms", "commit"];
  for (let i = 0; i < argv.length; i++) {
    const match = /^--([a-z-]+)(?:=(.*))?$/.exec(argv[i]);
    if (!match || Object.hasOwn(options, match[1]) || ![...values, "progress", "json"].includes(match[1])) throw new Error(`Usage: pnpm seo:audit [--project-root=<frozen>] [--report=<engineering.json>] [--out=reports/seo/report.json] [--output-dir=reports/seo/enter-seo] [--timeout-ms=${PAGE_TIMEOUT_MS}] [--progress] [--json]`);
    if (values.includes(match[1])) {
      const value = match[2] ?? argv[++i]; if (!value || value.startsWith("--")) throw new Error(`Missing --${match[1]} value`);
      options[match[1]] = value;
    } else { if (match[2] !== undefined) throw new Error("Flags do not take values"); options[match[1]] = true; }
  }
  if (options.commit && !/^[a-f0-9]{40}$/.test(options.commit)) throw new Error("--commit must be the exact 40-character frozen source revision");
  return options;
}

export async function runProjectAudit({ root = process.cwd(), reportFile, out = "reports/seo/report.json", outputDir = "reports/seo/enter-seo", url, commit, timeoutMs = PAGE_TIMEOUT_MS, onProgress, signal } = {}) {
  root = realpathSync(root);
  const relative = filename => path.relative(root, path.resolve(root, filename));
  const output = relative(out); containedPath(root, output, { missing: true });
  const policy = loadRenderPolicy(root), artifact = readArtifact(root);
  if (artifact) validateBuiltArtifact(root, artifact, policy);
  let report, raw;
  if (reportFile) {
    raw = regularBytes(containedPath(root, relative(reportFile)), ROUTE_REPORT_BYTES);
    report = parseStrictJson(raw, "engineering report");
    requireCurrentReport(report);
  }
  const isRuntime = artifact?.kind === "server" || policy?.deployment === "server";
  let server;
  try {
    let digest, target, routes, dist, mounts, publicationGrant;
    if (isRuntime) {
      if (!policy || artifact?.kind !== "server") throw new Error("Runtime enter-seo audit requires a successful matching server artifact and render policy");
      url = exactLoopbackUrl(url).href;
      target = report?.provenance?.target;
      const parsed = new URL(url);
      if (report?.scope !== "runtime" || parsed.origin !== target || !report.samples?.some(sample => sample.agent === "document" && sample.status === "checked" && sample.http_status >= 200 && sample.http_status < 300 && (sample.path === parsed.pathname || sample.path === decodeURIComponent(parsed.pathname))) || !renderPolicyAllowsSeo(policy, parsed.pathname)) throw new Error("Runtime enter-seo audit requires an exact checked public document sample from the current built local workerd report");
      report.route_inventory ??= discoverRoutes({ root, report, policy, artifact });
      routes = runtimeAuditRoutes(report.samples.filter(sample => renderPolicyAllowsSeo(policy, sample.path)), report);
      digest = report.provenance.artifact_sha256;
      if (!/^[a-f0-9]{64}$/.test(digest || "")) throw new Error("Runtime audit requires the exact current artifact digest");
    } else {
      if (url) throw new Error("Static audit owns its frozen dist listener; omit --url. Runtime --url must be a checked public workerd sample");
      dist = containedPath(root, artifact?.assets || "dist");
      digest = artifactDigest(dist);
      if (!report) report = checkArtifact(dist, loadSiteContext({ root }), { policy, artifact, routeAudit: true });
      if (report.scope !== "artifact") throw new Error("Static audit requires an artifact engineering report");
      const builtPaths = listPages(dist).map(page => page.path);
      const inventory = new Set(builtPaths);
      if (!Array.isArray(report.pages) || report.pages.length !== inventory.size || report.pages.some(page => !inventory.delete(page.path))) {
        throw new Error("Engineering page inventory does not match the frozen static build. Generate fresh checks.");
      }
      mounts = process.env.ENTER_SEO_MOUNTS ? process.env.ENTER_SEO_MOUNTS.split(",") : [];
      const origin = verifiedLogicalOrigin(report.site);
      if (mounts.length && !origin) throw new Error("A mounted audit requires the verified site origin");
      const route_inventory = report.route_inventory ?? discoverRoutes({ root, report, policy, artifact, mounts });
      routes = staticAuditPlan({ ...report, route_inventory }, policy, mounts, { resume: Boolean(process.env.ENTER_SEO_CHECKPOINT) });
      if (process.env.ENTER_SEO_STATIC_ONLY === "1") {
        for (const path of routes.paths.splice(0)) routes.failures.push({ path, reason: "AUDIT_ACCESS_UNCONFIRMED" });
      }
      report.route_inventory = route_inventory;
      publicationGrant = publication(report.site, mounts);
      await preparePublishedRoutes({ root, report, policy, artifact, live: publicationGrant, routes, signal, resume: Boolean(process.env.ENTER_SEO_CHECKPOINT) });
      routes.totalPages = routes.paths.length;
      let port = 0;
      if (process.env.ENTER_SEO_CHECKPOINT) {
        const checkpoint = resumeBatch(report, raw, process.env.ENTER_SEO_CHECKPOINT, routes.paths, digest,
          commit || process.env.ENTER_SEO_COMMIT, origin);
        port = checkpoint.port;
        routes.completedPages = checkpoint.completedPages;
        routes.paths = routes.paths.filter(p => checkpoint.pending.has(p));
        routes.previous = checkpoint.audits;
        const excluded = new Set(routes.failures.map(row => row.path));
        routes.failures.push(...report.route_audit_failures.filter(f => f.reason !== deferredRoute && !excluded.has(f.path)));
      }
      if (origin && process.env.ENTER_SEO_BATCH === "1") {
        if (process.env.ENTER_SEO_ROUTE_PREVIEW === "1") routes.previewFile = `${output}.preview`;
        for (const path of routes.paths.splice(STATIC_BATCH_SIZE)) routes.failures.push({ path, reason: deferredRoute });
      }
      server = await serveDist(dist, port);
      target = server.origin;
    }
    if (report.audit && report.audit.provenance.artifact_sha256 !== digest) throw new Error("The input report belongs to a different build. Generate fresh engineering checks.");
    const sourceCommit = commit || process.env.ENTER_SEO_COMMIT || report.source?.commit || null;
    if (sourceCommit !== null && !/^[a-f0-9]{40}$/.test(sourceCommit)) throw new Error("Audit source commit must be the exact frozen 40-character revision");
    if (commit && report.source?.commit && report.source.commit !== commit) throw new Error("Engineering report belongs to another frozen revision");
    const logicalOrigin = verifiedLogicalOrigin(report.site);
    if (isRuntime) {
      publicationGrant = publication(report.site);
      await preparePublishedRoutes({ root, report, policy, artifact, live: publicationGrant, routes, signal });
    }
    const result = await runRouteAudits({ report, target, mounts, live: publicationGrant, ...routes, root, logicalOrigin, verifyAccess: Boolean(logicalOrigin), outputDir, timeoutMs, onProgress, signal,
      source: isRuntime ? "local-workerd" : "local-dist", sourceCommit, artifactSha256: digest });
    if (!isRuntime && !publicationGrant && logicalOrigin && process.env.ENTER_SEO_STATIC_ONLY !== "1" &&
        !result.route_audit_failures.some(f => f.reason === deferredRoute)) {
      await checkClientAccess({ root, report: result, dist, policy, mounts, target, signal,
        budget: Math.min(timeoutMs, pageBudget(timeoutMs)()) });
      signal?.throwIfAborted();
    }
    const serialized = `${JSON.stringify(result)}\n`;
    writeContainedFile(root, output, serialized);
    if (!isRuntime && process.env.ENTER_SEO_BATCH === "1" && result.route_inventory?.version === 1 && result.route_audit_failures.some(f => f.reason === deferredRoute)) {
      const pending = result.route_audit_failures.filter(f => f.reason === deferredRoute).length;
      console.error(`enter_seo_pages: ${routes.totalPages - pending}/${routes.totalPages}`);
      console.error(`enter_seo_checkpoint: ${sha256(Buffer.from(serialized))}`);
    }
    return result;
  } finally { await server?.close(); }
}

if (isMain(import.meta.url)) {
  const cancellation = cliCancellation();
  try {
    const options = auditRunOptions(process.argv.slice(2));
    const report = await runProjectAudit({ root: options["project-root"], reportFile: options.report, out: options.out, outputDir: options["output-dir"], url: options.url, commit: options.commit,
      signal: cancellation.signal, timeoutMs: options["timeout-ms"] === undefined ? undefined : Number(options["timeout-ms"]), onProgress: options.progress ? event => console.error(JSON.stringify({ type: "enter_seo_audit_phase", ...event })) : undefined });
    if (options.json) console.log(JSON.stringify(report)); else printReport(report, { reportFile: options.out || "reports/seo/report.json" });
    // A persisted typed partial/failed report is a successful collection. The host decides retry/last-good handling.
  } catch (error) { console.error(JSON.stringify({ status: "failed", code: error.code || "AUDIT_SETUP_FAILED", message: error.message })); process.exitCode = 2; }
  finally { if (cancellation.signal.aborted) process.exitCode = 130; cancellation.close(); }
}
