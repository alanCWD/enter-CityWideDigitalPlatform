import { matchingRoutes, renderPolicyAllowsSeo } from "../render-policy-values.mjs";
import { canonicalAuditPath } from "./audit-path.mjs";
import { sitemapUrls } from "./dom.mjs";
import { concreteClientPath, describeClientRoutes } from "./client-routes.mjs";
import { sourceRoutes } from "./route-declarations.mjs";
import { frameworkRoutes } from "./react-route-files.mjs";

// Select actual page checks from the same export. A site-wide check or an
// unselected translation must never be used as evidence for a route.
function buildEvidence(report, selected) {
  const pages = new Map();
  if (report.scope !== "artifact") return pages;
  const fields = new Map([["title", "title"], ["description", "description"], ["open-graph", "open_graph"],
    ["canonical", "canonical"], ["robots", "robots"], ["landmarks", "main"], ["image-alt", "image_alt"]]);
  for (const row of report.checks ?? []) {
    if (row.source !== "static" || row.scope !== "page" || !selected.has(row.page) ||
        !["passed", "issues"].includes(row.status)) continue;
    const checks = pages.get(row.page) ?? new Map();
    if (row.name === "headings") {
      const issues = row.issue_rule_ids ?? [];
      if (row.status === "passed" || issues.some(id => id === "semantic.h1.missing" || id === "semantic.h1.multiple")) {
        checks.set("h1", row.status === "passed" ? "pass" : "issue");
      }
      if (issues.includes("semantic.heading.skip")) checks.set("heading_order", "issue");
    } else if (fields.has(row.name)) {
      checks.set(fields.get(row.name), row.status === "passed" ? "pass" : "issue");
    }
    if (checks.size) pages.set(row.page, checks);
  }
  return pages;
}

const trim = value => value.replace(/\/+$/, "") || "/";
const parts = value => value.split("/").filter(Boolean);
const parameter = /^:([\w-]+)$/;
const optional = /^:[\w-]+\?$/;
const catchAll = /^\[\[?\.\.\.[\w-]+\]\]?$/;

const isParameter = s => parameter.test(s) || optional.test(s);
const isDynamic = s => isParameter(s) || catchAll.test(s);

// The common path is linear. When a parameter is optional, maintain the
// possible offsets rather than expanding an exponential list of paths.
function matchingPattern({segments, optionalKey, pattern}, actual) {
  if (!optionalKey) {
    for (const [i, segment] of segments.entries()) {
      if (catchAll.test(segment)) return (segment.startsWith("[[") || actual.length > i) && pattern;
      if (!actual[i] || (!parameter.test(segment) && segment !== actual[i])) return false;
    }
    return actual.length === segments.length && pattern;
  }
  // Retain one matched label per offset so a short example can be checked
  // against exactly the parameter slots it actually supplied.
  const labels = parts(pattern);
  let offsets = new Map([[0, ""]]);
  for (const [i, segment] of segments.entries()) {
    const next = new Map();
    for (const [offset, label] of offsets) {
      if (catchAll.test(segment)) {
        if (segment.startsWith("[[") || actual.length > offset) return pattern;
        continue;
      }
      if (optional.test(segment)) next.set(offset, label);
      if (actual[offset] && (isParameter(segment) || segment === actual[offset])) next.set(offset + 1, label + "/" + labels[i]);
    }
    if (!next.size) return false;
    offsets = next;
  }
  return offsets.has(actual.length) && (offsets.get(actual.length) || "/");
}

// Patterns are labels only. Discovery never grants permission to fetch a URL.
export function discoverRoutes({ root, report, policy, artifact, mounts = [], links = [], published = false }) {
  const languages = new Set((report.site.languages ?? []).map(code => code.toLowerCase()));
  const unprefix = value => {
    const [first, ...rest] = parts(value);
    return languages.has(first?.toLowerCase()) ? `/${rest.join("/")}` : trim(value);
  };
  const localized = value => languages.size
    ? value.replace(/^\/(?:\[(?:lang|locale)\]|:(?:lang|locale)\??)(?=\/|$)/, "") || "/"
    : value;
  let limited = Boolean(report.files?.sitemap?.truncated);
  const limit = () => { limited = true; };
  const rules = new Map(), shapes = new Map();
  function add(value, client = false) {
    if (typeof value !== "string" || !value.isWellFormed()) return limit();
    // Only accept the UTF-8 spelling of a non-ASCII path. Encoded separators
    // and query fragments must never create an additional route.
    if (value.includes("%")) {
      try { value = decodeURIComponent(canonicalAuditPath(value)); }
      catch { return limit(); }
    }
    if (!value.startsWith("/") || /[#\\\s\p{C}]|\/\//u.test(value) || Buffer.byteLength(value) > 2048) return limit();
    value = unprefix(localized(value));
    const segments = parts(value).map(s => s === "*" ? "[[...rest]]" :
      s.replace(/^\[([\w-]+)\]$/, ":$1").replace(/^\{-\$([\w-]+)\}$/, ":$1?"));
    if (segments.some(s => s.includes("?") && !optional.test(s))) return limit();
    if (segments.some((s, i) => catchAll.test(s) ? i !== segments.length - 1 : /[\[\]*]/.test(s) || s === "." || s === "..")) return limit();
    // Parameter names can differ between a file route and a client table.
    // Keep the first spelling, without merging literal or catch-all siblings.
    const shape = segments.map(s => isParameter(s) ? ":" : catchAll.test(s) ? (s.startsWith("[[") ? "[[*]]" : "[*]") : s).join("/");
    const pattern = shapes.get(shape) ?? "/" + segments.join("/").replaceAll("?", "");
    if (rules.size >= 2048 && !rules.has(pattern)) return limit();
    shapes.set(shape, pattern);
    const dynamic = segments.some(isDynamic);
    const rank = segments.map(s => isParameter(s) ? "2" : catchAll.test(s) ? "1" : "3").join("") + "4";
    const prior = rules.get(pattern);
    // Optional and required parameters share one normalized inventory label.
    const variants = prior?.variants ?? [];
    const optionalKey = segments.flatMap((s, i) => optional.test(s) ? [i] : []).join(",");
    if (!prior || (optionalKey && !variants.some(v => v.optionalKey === optionalKey))) {
      variants.push({segments, optionalKey, pattern});
    }
    rules.set(pattern, { pattern, variants, rank, dynamic, client: client || prior?.client });
    return pattern;
  }
  const restricted = new Set(), declaredPublic = new Set(), publicPaths = new Set();
  for (const route of policy?.routes ?? []) {
    const pattern = add(route.path);
    if (!pattern) continue;
    if (route.access === "authenticated") restricted.add(pattern);
    if (route.access === "public" && route.seo) declaredPublic.add(pattern);
  }
  // Next emits both the pattern and individual prerendered paths. Instances
  // must not override a more general declaration as if they were fixed routes.
  for (const route of artifact?.routes ?? []) if (route.rendering !== "unknown" && route.path.includes("[")) add(route.path);
  for (const route of report.coverage.unassessed_routes ?? []) if (route.path.includes("[")) add(route.path);
  const bases = [...new Set(mounts.map(unprefix))].filter(base => base !== "/");
  const clients = new Map(), analyses = new Map(), disabledPatterns = new Set();
  const inspectClients = report.scope === "artifact" && report.site.origin_source === "platform" &&
    !report.site.seo_disabled && (!policy || (policy.deployment === "static" && policy.seo && policy.visibility !== "private"));
  const runtime = report.scope === "runtime" && report.site.origin_source === "platform" && !report.site.seo_disabled &&
    policy?.deployment === "server" && policy.seo && policy.visibility !== "private";
  if (inspectClients || runtime) {
    for (const route of policy?.routes ?? []) {
      if (!route.path.includes("[") && route.access !== "authenticated") continue;
      const pattern = add(route.path);
      if (pattern && route.access === "authenticated") clients.set(pattern, "declared_restricted");
      else if (inspectClients && pattern && route.seo && !clients.has(pattern)) clients.set(pattern, "candidate");
    }
  }
  const fileAnalyses = new Map();
  function page(value, analyze) {
    const pattern = add(value);
    if (!pattern || !(inspectClients || runtime)) return;
    if (inspectClients && !clients.has(pattern)) clients.set(pattern, "candidate");
    if (analyze && (!fileAnalyses.has(pattern) || value === pattern)) fileAnalyses.set(pattern, analyze);
  }
  function client(value, declaration, analyze, disabled, explicitPublic) {
    if (!value.startsWith("/") || value.includes("//")) return limit();
    value = localized(value);
    if (!declaration) {
      const pattern = add(value, true);
      if (pattern && explicitPublic) declaredPublic.add(pattern);
      if (disabled && pattern) {
        disabledPatterns.add(pattern);
        if (bases.length === 1 && pattern !== bases[0] && !pattern.startsWith(bases[0] + "/")) {
          disabledPatterns.add(trim(bases[0] + pattern));
        }
      }
      return pattern;
    }
    // A client router can be mounted under a path in every locale. Do not
    // guess between unrelated mounts or apply a base twice.
    const relative = unprefix(value);
    const mounted = bases.some(base => relative === base || relative.startsWith(base + "/"));
    if (!mounted && bases.length > 1) return limit();
    const pattern = add(!mounted && bases.length === 1 ? trim(bases[0] + relative) : relative, true);
    if (!pattern) return;
    if (disabled) disabledPatterns.add(pattern);
    if (declaration === "declared_restricted") restricted.add(pattern);
    if (explicitPublic) declaredPublic.add(pattern);
    // Only explicit render policy restrictions can veto an anonymous probe.
    if (inspectClients && !clients.has(pattern)) clients.set(pattern, "candidate");
    if ((inspectClients || runtime) && analyze && (!analyses.has(pattern) || declaration === "declared_restricted")) analyses.set(pattern, analyze);
  }
  const visitFile = frameworkRoutes(root, page, (value, analyze) => client(value, "candidate", analyze), limit);
  sourceRoutes(root, client, limit, visitFile);
  // Some static exports have an artifact but no compiler manifest. Preserve
  // a declared static page without treating a prerendered slug as a new route.
  const templates = [...rules.values()].filter(r => r.dynamic);
  for (const route of artifact?.routes ?? []) {
    if (route.rendering === "unknown" || route.path.includes("[")) continue;
    let path;
    try { path = unprefix(decodeURIComponent(canonicalAuditPath(route.path))); } catch { limit(); continue; }
    if (rules.has(path)) continue;
    const actual = parts(path);
    if (!templates.some(rule => rule.variants.some(s => matchingPattern(s, actual)))) page(path);
  }
  const ordered = [...rules.values()].sort((a, b) => Number(a.dynamic) - Number(b.dynamic) || b.rank.localeCompare(a.rank));
  const groups = new Map(ordered.map(({ pattern }) => [pattern, []]));
  const seen = new Set(), shortLabels = new Map();
  function sample(pathname, discovered = false) {
    const key = canonicalAuditPath(pathname);
    if (seen.has(key)) return;
    const value = unprefix(decodeURIComponent(key)), actual = parts(value);
    const base = bases.find(prefix => value.startsWith(prefix + "/"));
    const relative = base && parts(value.slice(base.length));
    let label;
    const rule = ordered.find(r => r.variants.some(s => {
      label = matchingPattern(s, actual) || (r.client && relative && matchingPattern(s, relative));
      return label;
    }));
    if (discovered && !rule) return;
    const pattern = rule?.pattern ?? value;
    if (discovered) {
      publicPaths.add(pattern);
      if (label !== pattern) shortLabels.set(pathname, label);
    }
    if (!groups.has(pattern)) groups.set(pattern, []);
    groups.get(pattern).push({ path: pathname, access: discovered ? "no_document" : "unknown" });
    seen.add(key);
  }
  for (const page of report.pages) sample(page.path);
  for (const entry of report.samples ?? []) if (entry.agent === "document") sample(entry.path);
  for (const route of report.coverage.unassessed_routes ?? []) if (!route.path.includes("[")) sample(route.path);
  if (report.site.origin) {
    let budget = 1024;
    for (const href of [...links, ...sitemapUrls(report.files?.sitemap?.content ?? "")]) {
      if (--budget < 0) { limit(); break; }
      try {
        const url = new URL(href, report.site.origin);
        if (url.origin !== report.site.origin || url.search || url.username || url.password || /\/(?:[:*]|%5B)/i.test(url.pathname)) continue;
        sample(url.pathname, true);
      } catch { limit(); }
    }
  }
  const inventory = [...groups].map(([pattern, samples]) => ({ pattern, samples }));
  const originalPatterns = new Map();
  // Keep every engineering document for validation and old reports. Both
  // selectors use the same visible groups, including opt-outs in settings.
  const disabled = new Set(report.pages.filter(p => p.seo_disabled).map(p => p.path));
  for (const group of inventory) {
    const { pattern, samples } = group;
    if (bases.length && !bases.some(base => pattern === base || pattern.startsWith(base + "/"))) {
      group.settings_hidden = true;
    }
    if (rules.get(pattern)?.dynamic) group.dynamic = true;
    const documents = samples.filter(s => s.access !== "no_document");
    if (disabledPatterns.has(pattern)) {
      for (const sample of documents) disabled.add(sample.path);
    }
    if (report.site.seo_disabled || disabledPatterns.has(pattern) || (documents.length && documents.every(s => disabled.has(s.path)))) {
      group.seo_disabled = true;
    }
    if (group.settings_hidden || group.seo_disabled) {
      clients.delete(pattern);
      continue;
    }
    // Only project evidence signals intent. A generated client path or a
    // successful anonymous probe alone never opts a page into site scoring.
    if (restricted.has(pattern) || policy?.visibility === "private") group.public_intent = false;
    else if (declaredPublic.has(pattern) || publicPaths.has(pattern) ||
        (report.scope === "artifact" && documents.length)) group.public_intent = true;

    // A client probe must have a single pattern matching every supplied
    // example. Prefer the full spelling. If only shorter examples exist,
    // keep the matched segments and never synthesize a missing parameter.
    if (!documents.length && clients.has(pattern) && samples.some(s => shortLabels.has(s.path))) {
      const label = path => shortLabels.get(path) ?? pattern;
      const candidates = samples.filter(s => concreteClientPath(label(s.path), s.path, report.site, mounts));
      const allowed = candidates.filter(s => matchingRoutes(policy, s.path).every(route => route.access === "public" && route.seo));
      const options = allowed.length ? allowed : candidates;
      const selected = options.find(s => !shortLabels.has(s.path)) ?? options.sort((a, b) =>
        parts(b.path).length - parts(a.path).length || label(a.path).localeCompare(label(b.path)))[0];
      if (!selected) continue;
      const chosen = label(selected.path);
      if (chosen !== pattern) {
        if (groups.has(chosen) || originalPatterns.has(chosen)) continue;
        originalPatterns.set(chosen, pattern);
        group.pattern = chosen;
        clients.set(chosen, clients.get(pattern));
      }
      group.samples = candidates.filter(s => label(s.path) === chosen);
    }
  }
  for (const page of report.pages) if (disabled.has(page.path)) page.seo_disabled = true;
  if (clients.size) describeClientRoutes({ inventory, clients, report, policy, mounts, limit, published });

  // A dynamic label is useful in settings, but only a real example may
  // enter the audit. Never turn a template itself into a request target.
  const result = { scan_scope: "concrete", limited, groups: inventory };
  const documents = new Set(report.pages.map(p => p.path));
  for (const row of report.samples ?? []) if (row.agent === "document") documents.add(row.path);
  const eligible = [...documents].filter(path => !report.site.seo_disabled && !disabled.has(path) &&
    (!mounts.length || mounts.some(m => path === m || path.startsWith(m + "/"))) &&
    concreteDocument(path) && renderPolicyAllowsSeo(policy, path));
  const selected = routeRepresentatives(eligible, { ...report, route_inventory: result });
  const evidence = buildEvidence(report, selected);
  for (const group of inventory) {
    const { pattern } = group;
    const document = group.samples.find(row => selected.has(row.path))?.path;
    if (group.dynamic) {
      const path = document ?? group.client_access?.path;
      if (!path) {
        delete group.client_access;
        continue;
      }
      group.sample_path = path;
    }
    if (group.settings_hidden || group.seo_disabled) continue;
    const source = originalPatterns.get(pattern) ?? pattern;
    const analyze = analyses.get(source) ?? fileAnalyses.get(source);
    if (analyze) {
      const analysis = analyze();
      // A thin client wrapper can coexist with a concrete page. Its file
      // layout can also supply analytics independently of the selected checks.
      const unknown = analysis.checks.every(check => check.status === "unknown");
      const page = analyses.has(source) && (unknown || !analysis.enterAnalytics)
        ? fileAnalyses.get(source)?.() : undefined;
      group.code_analysis = { checks: unknown && page ? page.checks : analysis.checks };
      // This is a source hint, never a score or evidence that a sample arrived.
      if (analysis.enterAnalytics || page?.enterAnalytics) group.enter_analytics = true;
    }
    const checksForPage = evidence.get(document);
    if (checksForPage) {
      const checks = group.code_analysis?.checks ?? [];
      for (const [id, status] of checksForPage) {
        if (!checks.some(check => check.id === id)) checks.push({ id, status });
      }
      group.code_analysis = { checks };
    }
    if (group.code_analysis) {
      if (!group.code_analysis.checks.length) group.code_analysis.checks.push({ id: "route_module", status: "unknown" });
    }
  }
  return result;
}

export function concreteDocument(path) {
  return !parts(path).some(s => isDynamic(s) || s === "*");
}

export const notSampled = "AUDIT_ROUTE_NOT_SAMPLED";

// Only select from the caller's eligible documents. Discovered examples and
// route patterns never add a URL to the build or to the runtime request list.
export function routeRepresentatives(paths, report, unavailable = new Set()) {
  const { site, route_inventory: inventory } = report;
  const languages = new Set((site.languages ?? []).map(code => code.toLowerCase()));
  const fallback = site.fallback_language?.toLowerCase();
  const entry = report.pages.find(page => page.language_entry)?.path;
  const groups = new Map();
  for (const group of inventory.groups) {
    for (const row of group.samples) groups.set(canonicalAuditPath(row.path), group);
  }
  const selected = new Map();
  for (const path of paths) {
    const key = canonicalAuditPath(path);
    const group = groups.get(key) ?? key;
    const first = parts(path)[0]?.toLowerCase();
    // A usable document beats a failed runtime response. Legacy language
    // selectors come after real homepages. Compare slugs lexically so
    // filesystem and response ordering cannot decide.
    const localeRank = path === entry ? 3 : !languages.has(first) ? 0 : first === fallback ? 1 : 2;
    const rank = localeRank + (unavailable.has(path) ? 4 : 0);
    const prior = selected.get(group);
    if (!prior || rank < prior.rank || (rank === prior.rank && path < prior.path)) selected.set(group, { path, rank });
  }
  return new Set([...selected.values()].map(item => item.path));
}

const accessByReason = {
  [notSampled]: "unsampled",
  AUDIT_POLICY_RESTRICTED: "restricted",
  AUDIT_ACCESS_RESTRICTED: "restricted",
  AUDIT_ROUTE_REDIRECTED: "redirect",
  AUDIT_STARTUP_UNCONFIRMED: "resource",
  AUDIT_DOCUMENT_UNAVAILABLE: "document",
  "Outside the verified site mount": "excluded",
  "Render policy excludes this page from SEO measurement": "excluded",
};

export function recordAccess(inventory, audits, failures) {
  const access = new Map();
  for (const { path, reason } of failures) {
    access.set(canonicalAuditPath(path), Object.hasOwn(accessByReason, reason) ? accessByReason[reason] : "unknown");
  }
  for (const audit of audits) {
    const code = audit.engines.lighthouse.code;
    access.set(canonicalAuditPath(audit.provenance?.requested_path ?? new URL(audit.url).pathname), code === "AUDIT_ROUTE_REDIRECTED" ? "redirect" : code === "AUDIT_STARTUP_UNCONFIRMED" ? "resource" :
      audit.access_confirmed ? "reachable" : "unknown");
  }
  for (const group of inventory.groups) for (const row of group.samples) {
    row.access = access.get(canonicalAuditPath(row.path)) ?? row.access;
  }
}
