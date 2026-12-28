import { matchingRoutes } from "../render-policy-values.mjs";
import { canonicalAuditPath, directNoindex, sameRoutePath } from "./audit-path.mjs";
import { canonicalLogicalOrigin, verifiedLogicalOrigin } from "./audit-network.mjs";
import { discoverRoutes } from "./route-inventory.mjs";
import { clientListing, concreteClientPath, MAX_PUBLISHED_SAMPLES } from "./client-routes.mjs";

// A URL in a sitemap or project configuration is never itself a host grant.
export function publication(site, mounts = [], env = process.env) {
  const commit = env.ENTER_SEO_PUBLISHED_COMMIT;
  if (!commit || env.ENTER_SEO_STATIC_ONLY === "1") return null;
  const origin = verifiedLogicalOrigin(site, env);
  const origins = (env.ENTER_SEO_PUBLISHED_ORIGINS || "").split(",").filter(Boolean);
  if (!origin || !/^[0-9a-f]{40}$/.test(commit) || origins.length > 16 || (origins.length && mounts.length) ||
      origins.some(value => canonicalLogicalOrigin(value) !== value) ||
      mounts.some(path => canonicalAuditPath(path) !== path || path.endsWith("/"))) throw new Error("Invalid published site grant");
  const supabaseRef = env.ENTER_SEO_SUPABASE_REF;
  return { origin, origins, mounts, commit, ...(/^[a-z0-9]{20}$/.test(supabaseRef) && { supabaseRef }) };
}

function sampleAllowed(path, policy, mounts) {
  if (mounts.length && !mounts.some(prefix => path === prefix || path.startsWith(prefix + "/"))) return false;
  return matchingRoutes(policy, path).every(route => route.access === "public" && route.seo);
}

// Freeze the complete URL selection before publishing the first progress count.
// Only links from a verified site or the frozen artifact can provide parameters.
export async function preparePublishedRoutes({ root, report, policy, artifact, live, routes, signal, resume }, api) {
  let inventory = report.route_inventory;
  if (resume) {
    if ((inventory.published_commit ?? null) !== (live?.commit ?? null)) throw new Error("Publication changed between batches");
    for (const group of inventory.groups) if (group.public_sample) routes.paths.push(group.public_sample);
    return;
  }
  if (!live || report.site.seo_disabled || policy?.visibility === "private" || policy?.seo === false) return;
  inventory.published_commit = live.commit;
  if (report.scope === "runtime") {
    // A runtime copy can lack published data. Validate the selected public
    // path online even when the local document returned a failure.
    live.runtimeDocuments = new Set(report.pages.map(p => p.path));
    const known = new Set(report.samples.filter(s => s.agent === "document").map(s => s.path));
    routes.failures = routes.failures.filter(failure => {
      if (!known.has(failure.path) || failure.reason === "AUDIT_ROUTE_NOT_SAMPLED" ||
          failure.reason === "Render policy excludes this page from SEO measurement") return true;
      routes.paths.push(failure.path);
      routes.completedPages--;
      return false;
    });
    return;
  }
  const { mounts } = live;
  // The local 404 fallback has a smaller budget than a verified published
  // scan. Re-plan capped groups only after the host grant is established.
  // Do not promote a synthesized client URL to public intent on refresh.
  const links = inventory.groups.filter(g => g.dynamic || g.public_intent || g.settings_hidden || g.seo_disabled)
    .flatMap(g => g.samples.filter(s => s.access === "no_document").map(s => s.path));
  const refresh = candidates => {
    inventory = discoverRoutes({ root, report, policy, artifact, mounts, links: candidates, published: true });
    inventory.published_commit = live.commit;
    report.route_inventory = inventory;
  };
  if (inventory.limited) refresh(links);
  const byPrefix = new Map();
  for (const group of inventory.groups) {
    if (!group.dynamic || group.settings_hidden || group.seo_disabled || group.sample_path || group.samples.length) continue;
    const prefix = clientListing(group.pattern);
    if (!prefix) continue;
    if (!byPrefix.has(prefix)) byPrefix.set(prefix, []);
    byPrefix.get(prefix).push(group.pattern);
  }
  if (byPrefix.size) {
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(15000)].filter(Boolean));
    const { fetchLiveSitemap, probeLiveRoute } = api ?? await import("./live-probe.mjs");
    // Prefer visible links for templates missing from the exported sitemap.
    // Scanning a listing for discovery is bounded separately from scoring it.
    const extra = new Set(), shorter = new Set();
    // Reserve discovery capacity for unresolved templates rather than
    // filling it with duplicate translations and already-exported pages.
    const languages = new Set((report.site.languages || []).map(l => l.toLowerCase()));
    const unprefix = path => {
      const parts = path.split("/").filter(Boolean);
      if (languages.has(parts[0]?.toLowerCase())) parts.shift();
      return "/" + parts.join("/");
    };
    const collect = paths => {
      for (const path of paths ?? []) {
        if (extra.size >= 1024) break;
        if (typeof path !== "string" || !path.startsWith("/") || !sampleAllowed(path, policy, mounts)) continue;
        let key;
        try { key = unprefix(decodeURIComponent(canonicalAuditPath(path))); } catch { continue; }
        const length = key.split("/").length;
        for (;;) {
          const patterns = byPrefix.get(key);
          if (patterns?.some(pattern => concreteClientPath(pattern, path, report.site, mounts))) {
            extra.add(path);
            break;
          }
          // The normalized inventory omits optional markers. Reserve exact
          // matches first and let discovery re-check shorter candidates
          // against the original declarations before scheduling any probe.
          if (shorter.size < 1024 && patterns?.some(pattern => pattern.split("/").length > length)) shorter.add(path);
          if (key === "/") break;
          key = key.slice(0, key.lastIndexOf("/")) || "/";
        }
      }
    };
    try {
      collect(await fetchLiveSitemap({ ...live, signal: deadline }));
      const entry = unprefix(mounts[0] ?? "/");
      const listings = routes.paths.filter(path => {
        const key = unprefix(path);
        return key === entry || byPrefix.has(key);
      }).slice(0, 3);
      const seen = new Map();
      for (const path of listings) {
        if (deadline.aborted || extra.size >= 1024) break;
        const probe = await probeLiveRoute({ ...live, root, path, signal: deadline });
        if (deadline.aborted) break;
        if (probe.status !== "unconfirmed") seen.set(path, probe);
        if (probe.status === "ok") collect(probe.links);
      }
      // This cache never crosses a checkpoint or a project boundary.
      live.probes = seen;
    } catch { signal?.throwIfAborted(); }
    signal?.throwIfAborted();
    if (extra.size || shorter.size) refresh([...new Set([...extra, ...links, ...shorter])]);
  }
  let added = 0;
  for (const group of inventory.groups) {
    const access = group.client_access;
    if (access?.reason !== "unconfirmed" || !access.path || !sampleAllowed(access.path, policy, mounts)) continue;
    if (added >= MAX_PUBLISHED_SAMPLES || routes.paths.length >= 10000) { inventory.limited = true; break; }
    // This explicit selection gives discovery-only paths a separate accounting
    // identity. They are never represented as documents in the build.
    group.public_sample = access.path;
    delete group.client_access;
    routes.paths.push(access.path);
    added++;
  }
}

const reason = {
  restricted: "AUDIT_ACCESS_RESTRICTED", redirect: "AUDIT_ROUTE_REDIRECTED",
  broken: "AUDIT_DOCUMENT_UNAVAILABLE", index_issue: "AUDIT_DOCUMENT_UNAVAILABLE",
};

export async function measurePublished({ live, group, path, args, measure, probe }) {
  const { signal, root } = args;
  const { origin, origins, mounts, commit, supabaseRef } = live;
  let result = live.probes?.get(path);
  try {
    if (!result && !probe) probe = (await import("./live-probe.mjs")).probeLiveRoute;
    result ??= await probe({ origin, origins, mounts, supabaseRef, root, path, signal });
  } catch { signal?.throwIfAborted(); }
  signal?.throwIfAborted();
  const { status = "unconfirmed", issues = [], http_status, final_path, final_status, final_origin } = result ?? {};
  const observation = { source: "live", status, issues, http_status, final_path, final_status, final_origin, path,
    ...(result?.readable === true ? { readable: true } : {}),
    checked_at: new Date().toISOString(), published_commit: commit };
  const fallback = async code => {
    group.observation = { source: "cloudflare_fallback", status: "unconfirmed", issues: ["challenge"],
      path, checked_at: observation.checked_at, published_commit: commit, http_status: code };
    if (group.public_sample || (live.runtimeDocuments && !live.runtimeDocuments.has(path))) {
      return { failure: "AUDIT_ACCESS_UNCONFIRMED" };
    }
    const audit = await measure(args);
    if (audit.access_confirmed) group.observation.status = "ok";
    return { audit };
  };
  if (status === "challenge") return fallback(final_status ?? http_status);
  group.observation = observation;
  const expectNoindex = group.public_intent === true && !group.settings_hidden && !group.seo_disabled && directNoindex(observation);
  if (status !== "ok" && !expectNoindex) return { failure: reason[status] || "AUDIT_ACCESS_UNCONFIRMED" };
  const final = final_path || path;
  if (!sameRoutePath(path, final) || (final_origin && final_origin !== origin && !origins.includes(final_origin))) {
    observation.status = "redirect";
    return { failure: "AUDIT_ROUTE_REDIRECTED" };
  }
  try {
    const audit = await measure({ ...args, logicalOrigin: final_origin || origin,
      url: new URL(args.url).origin + canonicalAuditPath(final), live: { origin: final_origin || origin, mounts, commit, supabaseRef, expectNoindex } });
    audit.provenance.requested_path = path;
    return { audit };
  } catch (error) {
    if (error.code === "AUDIT_CLOUDFLARE_CHALLENGE") return fallback(error.http_status);
    if (error.code === "AUDIT_ACCESS_UNCONFIRMED") {
      // The response changed between the first navigation and measurement.
      // Never keep the earlier success, even if one of the engines completed.
      const observed = error.observation;
      group.observation = {
        source: "live", status: observed?.status ?? "unconfirmed", path, issues: observed?.issues ?? [],
        http_status: observed?.http_status ?? error.http_status, final_status: observed?.final_status,
        final_path: observed?.final_path ?? final_path, final_origin, published_commit: commit,
        ...(observed?.readable === true ? { readable: true } : {}), checked_at: new Date().toISOString(),
      };
      return { failure: reason[observed?.status] || "AUDIT_ACCESS_UNCONFIRMED" };
    }
    throw error;
  }
}

// Restricted documents never borrow the public shell's audit. These are
// observations on that exact file, with no numeric score inferred from them.
export function addCodeFindings(report, failures, groups, mounts = []) {
  const restricted = new Set(failures.filter(f => f.reason === "AUDIT_POLICY_RESTRICTED").map(f => f.path));
  if (!restricted.size) return;
  const documents = new Map(report.pages.map(page => [page.path, page]));
  for (const { path, reason } of failures) {
    if (reason !== "AUDIT_POLICY_RESTRICTED" ||
        (mounts.length && !mounts.some(m => path === m || path.startsWith(m + "/")))) continue;
    const group = groups.get(canonicalAuditPath(path)), page = documents.get(path);
    if (!group || (group.dynamic && !group.sample_path) || group.observation || !page || group.samples.some(row => !restricted.has(row.path))) continue;
    const issues = [];
    if (!page.title) issues.push("missing_title");
    if (!page.description) issues.push("missing_description");
    if (!page.canonical) issues.push("missing_canonical");
    if (page.structured_data === 0) issues.push("no_structured_data");
    group.observation = { source: "build", status: "login_required", path, issues, checked_at: report.generated_at };
  }
}
