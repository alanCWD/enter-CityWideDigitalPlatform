import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { findChrome, resolveDistFile } from "../cdp.mjs";
import { matchingRoutes } from "../render-policy-values.mjs";
import { loopbackTransport, verifiedLogicalOrigin } from "./audit-network.mjs";
import { canonicalAuditPath } from "./audit-path.mjs";
import { concreteClientPath, MAX_CLIENT_PROBES } from "./client-routes.mjs";
import { probeClientPage } from "./client-page-probe.mjs";

// Only the site's exported fallback can answer a client-only URL. Never
// substitute an authenticated entry file or remap the response to a 200.
export function clientTargets(report, dist, policy, mounts) {
  if (report.scope !== "artifact" || policy?.deployment !== "static" || !policy.seo ||
      policy.visibility === "private" || !existsSync(path.join(dist, "404.html"))) return [];
  const selected = [];
  for (const group of report.route_inventory?.groups ?? []) {
    const { pattern, samples, client_access: access } = group;
    if (access?.reason !== "unconfirmed" || !access.path || !samples.length ||
        !samples.every(s => s.access === "no_document") || !samples.some(s => s.path === access.path)) continue;
    if (!concreteClientPath(pattern, access.path, report.site, mounts) ||
        matchingRoutes(policy, access.path).some(route => route.access === "authenticated") ||
        resolveDistFile(dist, access.path)) continue;
    selected.push(access);
    if (selected.length >= MAX_CLIENT_PROBES) break;
  }
  return selected;
}

// Best effort, after the final scoring preview. No diagnostic can manufacture
// a measured page or invalidate a completed audit if the browser is unavailable.
export async function checkClientAccess({ root, report, dist, policy, mounts, target, signal, budget }) {
  const origin = verifiedLogicalOrigin(report.site);
  if (!origin || budget < 1000 || signal?.aborted) return;
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(Math.min(30000, budget))].filter(Boolean));
  let transport;
  try {
    const selected = clientTargets(report, dist, policy, mounts);
    if (!selected.length) return;
    const chrome = findChrome();
    if (!chrome) return;
    transport = await loopbackTransport(target + "/", {
      logicalOrigin: origin, tlsDirectory: path.join(root, ".enter-route-tls-" + randomUUID()),
      limits: { requests: 4096, bytes: 128 * 1024 * 1024 },
    });
    for (const access of selected) {
      if (deadline.aborted) break;
      const url = origin + canonicalAuditPath(access.path);
      const observation = await probeClientPage({ chrome, transport, url, signal: deadline });
      if (!deadline.aborted) Object.assign(access, observation);
    }
  } catch {
    // Unfinished entries retain their initial "unconfirmed" observation.
  } finally {
    await transport?.close();
  }
}
