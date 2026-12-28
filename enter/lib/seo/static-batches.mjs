import { createHash } from "node:crypto";
import { canonicalAuditPath } from "./audit-path.mjs";
import { matchingRoutes, renderPolicyAllowsSeo } from "../render-policy-values.mjs";
import { exactLoopbackUrl } from "./audit-network.mjs";
import { concreteDocument, notSampled, routeRepresentatives } from "./route-inventory.mjs";

export const STATIC_BATCH_SIZE = 4;
export const deferredRoute = "Pending next static audit batch";
export const unstartedRoute = "Route audit time budget exhausted before measurement";
const key = path => path.replace(/\/+$/, "") || "/";

// Mounts come from the host's verified project binding. Never derive an
// origin from a project's HTML, canonical tag or browser redirect.
export function staticAuditPlan(report, policy, mounts, { resume = false } = {}) {
  const failures = [], eligible = [];
  for (const { path, seo_disabled } of report.pages) {
    if (report.site?.seo_disabled || seo_disabled || (!resume && !concreteDocument(path)) || !renderPolicyAllowsSeo(policy, path)) {
      const restricted = !report.site?.seo_disabled &&
        matchingRoutes(policy, path).some(route => route.access === "authenticated");
      failures.push({ path, reason: restricted ? "AUDIT_POLICY_RESTRICTED" : "Render policy excludes this page from SEO measurement" });
    } else if (mounts.length && !mounts.some(mount => path === mount || path.startsWith(mount + "/"))) {
      failures.push({ path, reason: "Outside the verified site mount" });
    } else eligible.push(path);
  }

  // Resume the original selection, including older checkpoints which scheduled
  // every eligible URL. resumeBatch verifies the host's digest before any work.
  let selected;
  if (resume) {
    const skipped = new Set(report.route_audit_failures.filter(row => row.reason === notSampled).map(row => row.path));
    selected = new Set(eligible.filter(path => !skipped.has(path)));
  } else {
    selected = routeRepresentatives(eligible, report);
  }
  for (const path of eligible) if (!selected.has(path)) failures.push({ path, reason: notSampled });

  const paths = eligible.filter(path => selected.has(path));
  const homes = new Map(mounts.map((mount, index) => [mount, index]));
  const priority = path => homes.get(key(path)) ?? (path === "/" ? mounts.length + 1 : mounts.length);
  paths.sort((a, b) => priority(a) - priority(b));
  return { paths, failures };
}

export function resumeBatch(report, raw, hash, paths, digest, commit, origin) {
  if (!/^[0-9a-f]{64}$/.test(hash) || createHash("sha256").update(raw).digest("hex") !== hash || !origin) {
    throw new Error("Static audit checkpoint changed");
  }
  const receipt = report.route_inventory;
  const transport = report.audit?.provenance?.transport_origin ?? receipt?.transport_origin;
  if (receipt && (receipt.version !== 1 || receipt.transport_origin !== transport || receipt.source_commit !== commit || receipt.artifact_sha256 !== digest || receipt.origin !== origin)) throw new Error("Static inventory does not belong to this build");
  const port = Number(exactLoopbackUrl(transport + "/").port);
  if (!transport.startsWith("http://127.0.0.1:") || port < 1024) throw new Error("Invalid listener checkpoint");
  const attempted = new Set();
  const audits = report.route_audits;
  for (const audit of audits) {
    const p = audit.provenance;
    const published = p.source === "published" && p.published_commit && p.published_commit === receipt?.published_commit;
    if ((!published && (p.source !== "local-dist" || p.logical_origin !== origin)) || p.artifact_sha256 !== digest || p.source_commit !== commit || p.transport_origin !== transport) {
      throw new Error("Static audit checkpoint does not belong to this build");
    }
    attempted.add(canonicalAuditPath(p.requested_path ?? new URL(audit.url).pathname));
  }
  const pending = new Set(report.route_audit_failures.filter(f => f.reason === deferredRoute).map(f => f.path));
  const allowed = new Set(paths.map(canonicalAuditPath));
  if (!pending.size || (!audits.length && !receipt) || [...attempted].some(path => !allowed.has(path)) ||
      [...pending].some(path => !paths.includes(path) || attempted.has(canonicalAuditPath(path)))) throw new Error("Invalid static audit checkpoint inventory");
  for (const failure of report.route_audit_failures) {
    if (failure.reason === deferredRoute || failure.reason === unstartedRoute) continue;
    const path = canonicalAuditPath(failure.path);
    if (allowed.has(path)) attempted.add(path);
  }
  return { port, audits, pending, completedPages: attempted.size };
}
