import { writeContainedFile } from "../runtime-files.mjs";
import { canonicalAuditPath } from "./audit-path.mjs";
import { attachAudit } from "./audit.mjs";
import { AUDIT_LIMITS, runAudit } from "./audit-runner.mjs";
import { notSampled, recordAccess, routeRepresentatives } from "./route-inventory.mjs";
import { createCheckProgress } from "./progress.mjs";
import { deferredRoute, unstartedRoute } from "./static-batches.mjs";
import { measurePublished, addCodeFindings } from "./published-routes.mjs";
import { pageBudget } from "./page-budget.mjs";

export const ROUTE_REPORT_BYTES = 16 * 1024 * 1024;
const reportBytes = report => Buffer.byteLength(JSON.stringify(report)) + 1;

// An attempted route has a full independent v2 result, even if both engines failed.
// Failures here describe routes that never produced a typed audit.
export async function runRouteAudits({ report, target, paths, failures = [], previous = [], timeoutMs = AUDIT_LIMITS.engine_ms,
  completedPages = previous.length, totalPages = completedPages + paths.length,
  signal, onProgress, previewFile, live, mounts, ...options }, measure = runAudit) {
  const nextBudget = pageBudget(timeoutMs);
  const audits = [...previous];
  const inventoryPaths = new Map(previous.map(audit => [audit.url, audit.provenance?.requested_path ?? new URL(audit.url).pathname]));
  const byPath = new Map();
  for (const group of report.route_inventory?.groups ?? []) {
    for (const row of group.samples) byPath.set(canonicalAuditPath(row.path), group);
  }
  addCodeFindings(report, failures, byPath, mounts);
  const routeFailures = [...failures];
  const context = { target, options, inventoryPaths };
  // Both engines share one writer. A route advances once, after its final outcome.
  const progress = createCheckProgress({ root: options.root, phase: report.scope === "runtime" ? "runtime_checks" : "build_and_checks", total: 0, resume: true });
  if (totalPages) progress.pages(completedPages, totalPages);
  for (const [index, pathname] of paths.entries()) {
    signal?.throwIfAborted();
    const deferRemaining = reason => {
      for (const path of paths.slice(index)) routeFailures.push({ path, reason });
    };
    const remaining = nextBudget();
    if (remaining < 1000) {
      // A checkpoint must resume every unstarted route, including the tail
      // of this batch. Without a continuation the deadline is terminal.
      deferRemaining(routeFailures.some(row => row.reason === deferredRoute) ? deferredRoute : unstartedRoute);
      break;
    }
    const budgetSignal = AbortSignal.timeout(remaining);
    const routeSignal = AbortSignal.any([signal, budgetSignal].filter(Boolean));
    try {
      const encoded = canonicalAuditPath(pathname);
      const args = { ...options, url: target + encoded, timeoutMs: Math.min(timeoutMs, remaining), signal: routeSignal, onProgress, progress };
      const group = byPath.get(encoded);
      const measured = live ? await measurePublished({ live, group, path: pathname, args, measure }) : { audit: await measure(args) };
      if (measured.audit && inventoryPaths.has(measured.audit.url)) {
        routeFailures.push({path: pathname, reason: "AUDIT_ROUTE_REDIRECTED"});
        if (group?.observation) group.observation.status = "redirect";
      } else if (measured.audit) {
        audits.push(measured.audit);
        inventoryPaths.set(measured.audit.url, pathname);
      } else routeFailures.push({ path: pathname, reason: measured.failure });
    } catch (error) {
      signal?.throwIfAborted();
      routeFailures.push({ path: pathname, reason: budgetSignal.aborted ? "AUDIT_PAGE_TIMEOUT" :
        (error.code?.startsWith?.("AUDIT_") ? error.message : "Route audit failed before producing a result") });
    }
    signal?.throwIfAborted();
    // Non-final batches publish their last route through the checkpoint.
    // The final score can already be shown while the host runs browser checks.
    if (previewFile && (index + 1 < paths.length || completedPages + 1 === totalPages)) {
      try {
        // The report builder updates access and may trim oversized audits.
        // Keep those changes out of the live batch and its eventual checkpoint.
        const snapshot = { ...report, route_inventory: structuredClone(report.route_inventory) };
        const pending = paths.slice(index + 1).map(path => ({ path, reason: deferredRoute }));
        const preview = routeReport(snapshot, audits.slice(), routeFailures.concat(pending), context);
        writeContainedFile(options.root, previewFile, `${JSON.stringify(preview)}\n`);
      } catch {
        // A preview is best effort. The regular checkpoint remains authoritative.
      }
    }
    progress.pages(++completedPages, totalPages);
  }
  return routeReport(report, audits, routeFailures, context);
}

function routeReport(report, audits, routeFailures, { target, options, inventoryPaths }) {
  const representative = audits.find(audit => audit.status === "completed") || audits.find(audit => audit.dimensions.length) || audits[0];
  const result = attachAudit(report, representative);
  if (!representative) delete result.audit;
  result.route_audits = audits;
  result.route_audit_failures = routeFailures;
  if (options.verifyAccess) {
    result.route_inventory = { ...report.route_inventory, version: 1, origin: options.logicalOrigin,
      source_commit: options.sourceCommit, artifact_sha256: options.artifactSha256, transport_origin: target };
  }
  if (result.route_inventory) recordAccess(result.route_inventory, audits, routeFailures);
  // A runtime replica may lack all production data. Keep checked_pages at
  // zero, but recognize the explicit, independently observed live evidence.
  if (result.scope === "runtime" && result.coverage?.status === "unknown" &&
      result.route_inventory?.groups.some(g => g.observation?.source === "live" && g.observation.http_status)) {
    result.coverage.status = "partial";
  }

  // Keep the report within the host read boundary, preserving the representative and
  // an explicit outcome for each additional route. Raw measurements remain on disk.
  let bytes = reportBytes(result);
  for (let index = audits.length - 1; bytes > ROUTE_REPORT_BYTES && index >= 0; index--) {
    const audit = audits[index];
    if (audit === representative) continue;
    const failure = { path: inventoryPaths.get(audit.url), reason: "Route audit exceeds the scan report size limit; raw results retained locally" };
    audits.splice(index, 1);
    routeFailures.push(failure);
    bytes -= reportBytes(audit) - reportBytes(failure) - 1;
  }
  if (result.route_inventory) recordAccess(result.route_inventory, audits, routeFailures);
  if (reportBytes(result) > ROUTE_REPORT_BYTES) throw new Error("Engineering findings and representative audit exceed the 16 MiB scan report limit");
  return result;
}

export function runtimeAuditRoutes(samples, report) {
  const paths = [], failures = [];
  const disabled = new Set(report?.pages?.filter(page => page.seo_disabled).map(page => page.path));
  for (const sample of samples) {
    if (sample.agent !== "document") continue;
    if (report?.site?.seo_disabled || disabled.has(sample.path)) {
      failures.push({ path: sample.path, reason: "Render policy excludes this page from SEO measurement" });
      continue;
    }
    if (sample.status === "checked" && Number.isInteger(sample.http_status) && sample.http_status >= 200 && sample.http_status < 300) paths.push(sample.path);
    else {
      const status = sample.http_status;
      const reason = status === 401 || status === 403 ? "AUDIT_ACCESS_RESTRICTED" : status >= 300 && status < 400 ? "AUDIT_ROUTE_REDIRECTED" :
        status >= 400 ? "AUDIT_DOCUMENT_UNAVAILABLE" : sample.reason || "Runtime document could not be assessed";
      failures.push({ path: sample.path, reason });
    }
  }
  // Preserve every document response, including failed requests. A group
  // without any usable HTML already has an outcome before the engines start.
  if (!report) return { paths, failures, completedPages: failures.length, totalPages: paths.length + failures.length };
  const unavailable = new Set(failures.filter(failure => failure.reason !== "Render policy excludes this page from SEO measurement").map(failure => failure.path));
  const selected = routeRepresentatives([...paths, ...unavailable], report, unavailable);
  // A failed runtime request can cause a different locale to win.
  for (const group of report.route_inventory.groups) {
    if (!group.dynamic) continue;
    const representative = group.samples.find(row => selected.has(row.path));
    if (representative) group.sample_path = representative.path;
  }
  for (const failure of failures) if (unavailable.has(failure.path) && !selected.has(failure.path)) failure.reason = notSampled;
  for (const path of paths) if (!selected.has(path)) failures.push({ path, reason: notSampled });
  const representatives = paths.filter(path => selected.has(path));
  return { paths: representatives, failures, completedPages: selected.size - representatives.length, totalPages: selected.size };
}
