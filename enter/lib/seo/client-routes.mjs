import { matchingRoutes } from "../render-policy-values.mjs";
import { canonicalAuditPath } from "./audit-path.mjs";

const restricted = "declared_restricted";
export const MAX_CLIENT_PROBES = 16;
export const MAX_PUBLISHED_SAMPLES = 64;

// A guard in project source is useful for the code report only. The
// project's render policy and the anonymous response decide eligibility.
export function clientDeclaration(fields, parent) {
  if (parent === restricted) return restricted;
  for (const field of fields) {
    const name = field.key?.name ?? field.key?.value ?? field.name?.name;
    const value = field.value?.expression ?? field.value;
    if ((name === "guard" || name === "requiresAuth") &&
        ((field.type === "JSXAttribute" && !value) || value?.value === true)) return restricted;
    if (name === "roles" && (value?.type === "Identifier" || value?.elements?.length)) return restricted;
    if (name === "access" && ["restricted", "authenticated"].includes(value?.value)) return restricted;
  }
  return "candidate";
}

const within = (path, mounts) => !mounts.length || mounts.some(mount => mount === "/" || path === mount || path.startsWith(mount + "/"));
const dynamic = segment => /^:[\w-]+$/.test(segment);

// Use the same segment grammar for looking up a listing and for accepting
// its examples. A literal colon inside a slug is not a route parameter.
export function clientListing(pattern) {
  const segments = pattern.split("/");
  const index = segments.findIndex(dynamic);
  if (index > 0) return segments.slice(0, index).join("/") || "/";
}

export function concreteClientPath(pattern, path, site, mounts) {
  if (!within(path, mounts)) return false;
  try {
    const decoded = decodeURIComponent(canonicalAuditPath(path));
    const segments = decoded.split("/").filter(Boolean);
    if (site.languages?.some(lang => lang.toLowerCase() === segments[0]?.toLowerCase())) segments.shift();
    const labels = pattern.split("/").filter(Boolean);
    return labels.length === segments.length && labels.every((label, i) =>
      dynamic(label) ? !/[:*]/.test(segments[i]) : label === segments[i]);
  } catch { return false; }
}

function candidatePaths({ pattern, samples, dynamic: template }, site, mounts) {
  const paths = samples.map(item => item.path);
  if (!template && !pattern.split("/").some(dynamic)) paths.push(pattern);
  const rank = path => {
    const first = path.split("/")[1]?.toLowerCase();
    if (!site.languages?.some(lang => lang.toLowerCase() === first)) return 0;
    return first === site.fallback_language?.toLowerCase() ? 1 : 2;
  };
  return [...new Set(paths)].filter(path => concreteClientPath(pattern, path, site, mounts))
    .sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
}

// Client-only evidence never enters the engineering inventory, page counts or
// audit target list. A document that already owns this group takes precedence.
export function describeClientRoutes({ inventory, clients, report, policy, mounts, limit, published }) {
  const site = report.site;
  const paths = new Set(inventory.flatMap(group => group.samples.map(row => canonicalAuditPath(row.path))));
  let extras = inventory.reduce((n, group) => n + group.samples.filter(s => s.access === "no_document").length, 0);
  const max = published ? MAX_PUBLISHED_SAMPLES : MAX_CLIENT_PROBES;
  let scheduled = 0;
  for (const group of inventory) {
    const { pattern, samples } = group;
    const declaration = clients.get(pattern);
    if (!declaration || samples.some(row => row.access !== "no_document")) continue;
    // Catch-all patterns do not identify a particular page. Ambiguous
    // patterns, hidden parameters and paths outside the binding stay inert.
    if (pattern === "/" || encodeURI(pattern).length > 2048 || !pattern.split("/").slice(1).every(part => dynamic(part) || /^[\p{L}\p{N}._~-]+$/u.test(part)) ||
        !within(pattern, mounts) || samples.some(row => !concreteClientPath(pattern, row.path, site, mounts))) continue;
    const denied = path => matchingRoutes(policy, path).some(route => route.access === "authenticated");
    const blocked = denied(pattern);
    if (blocked || declaration !== "candidate") {
      group.client_access = { reason: blocked ? restricted : declaration };
      continue;
    }
    const candidates = candidatePaths(group, site, mounts);
    const path = candidates.find(path => !denied(path));
    if (!path) {
      group.client_access = { reason: candidates.length ? restricted : "no_sample" };
      continue;
    }
    group.client_access = { reason: "unconfirmed" };
    if (scheduled >= max) { limit(); continue; }
    if (!samples.some(sample => sample.path === path)) {
      const key = canonicalAuditPath(path);
      if (paths.has(key) || extras >= 1024) { limit(); continue; }
      samples.push({ path, access: "no_document" });
      paths.add(key);
      extras++;
    }
    group.client_access.path = path;
    scheduled++;
  }
}
