// Runs the registered checks over the exported artifact and assembles the
// report (schema_version 1). The rules live in ./checks, metadata in
// ./catalogue.mjs.

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { isLanguageEntryPage, listPages, markdownFileFor, parsePage, pathKey, readHead } from "../pages.mjs";
import { makeIssue, SEO_CHECKER_VERSION, sortIssues, summarize } from "./catalogue.mjs";
import { CHECKS } from "./checks/index.mjs";
import { hreflangCheck } from "./checks/metadata.mjs";
import { localeFromPath } from "./dom.mjs";
import { auditScore, engineeringFindings } from "./audit.mjs";
import { evaluation, unassessedBrowserChecks } from "./evaluations.mjs";
import { observeSiteFiles } from "./site-files.mjs";
import { createCheckProgress } from "./progress.mjs";
import { discoverRoutes } from "./route-inventory.mjs";
import { staticAuditPlan } from "./static-batches.mjs";

function collectChecks(ctx, artifact, { evaluations = [], source = "static", agent, onCheck } = {}, retain = issues => issues) {
  const issues = [];
  const record = (receipt, found = []) => { evaluations.push(receipt); onCheck?.(receipt, found); };
  const run = (check, scope, input) => {
    const page = scope === "page" ? input : null;
    const applies = check.applies?.[scope];
    let applicability;
    try { applicability = typeof applies === "function" ? applies(input, ctx, artifact) : applies; }
    catch (error) {
      record(evaluation(check, { source, scope, page: page?.path ?? null, agent, status: "unassessed", reason: "check_execution_failed" }));
      const failure = error instanceof Error ? error : new Error("Check execution failed", { cause: error });
      failure.checkExecution = true; throw failure;
    }
    if (applicability !== true) {
      record(evaluation(check, { source, scope, page: page?.path ?? null, agent,
        status: typeof applicability === "string" ? "not_applicable" : "unassessed",
        reason: typeof applicability === "string" ? applicability : "applicability_not_declared" }));
      // Preserve legacy custom check callers, without turning no findings into a pass.
      if (applicability !== undefined) return;
    }
    const found = [];
    try {
      check[scope](input, ctx, artifact, (ruleId, extra) => found.push(makeIssue(ruleId, { ...(page ? { page: page.path, file: page.file } : {}), ...extra })));
    } catch (error) {
      record(evaluation(check, { source, scope, page: page?.path ?? null, agent, status: "unassessed", reason: "check_execution_failed" }));
      const failure = error instanceof Error ? error : new Error("Check execution failed", { cause: error });
      failure.checkExecution = true;
      throw failure;
    }
    const retained = retain(found);
    issues.push(...retained);
    if (applicability === true) record(evaluation(check, { source, scope, page: page?.path ?? null, agent, status: found.length ? "issues" : "passed", issueRuleIds: found.map(issue => issue.rule_id) }), retained);
  };
  return { run, issues, evaluations };
}

/** Runs every check; page checks get `page`/`file` filled in, site checks set their own. */
export function runChecks(pages, ctx, artifact, checks = CHECKS, options = {}) {
  const { run, issues } = collectChecks(ctx, artifact, options);
  for (const check of checks) {
    if (check.page) for (const page of pages) run(check, "page", page);
    if (check.site) run(check, "site", pages);
  }
  return sortIssues(issues);
}

function readArtifactPage(distDir, { file, path: pagePath }, ctx) {
  const { document } = parsePage(distDir, file);
  const head = readHead(document);
  return {
    file, path: pagePath, head, document,
    isEntry: isLanguageEntryPage(pagePath, head, ctx),
    locale: localeFromPath(pagePath, ctx),
    shouldIndex: ctx.indexable && !head.noindex,
  };
}

function artifactChecks(ctx, artifact, count) {
  const planned = CHECKS.reduce((n, check) => n + (check.page ? count : 0) + (check.site ? 1 : 0), 0);
  const progress = createCheckProgress({ root: ctx.root, phase: "build_and_checks", total: planned });
  const runs = CHECKS.map(check => ({ check, ...collectChecks(ctx, artifact, { onCheck: progress.receipt }, structuredClone) }));
  const pageRuns = runs.filter(({ check }) => check.page && check !== hreflangCheck);
  function checkPage(parsed) {
    const markdownFile = markdownFileFor(parsed.file);
    const markdownPath = path.join(artifact.distDir, markdownFile);
    if (existsSync(markdownPath)) artifact.markdown.set(markdownFile, readFileSync(markdownPath, "utf8"));
    for (const { check, run } of pageRuns) run(check, "page", parsed);
    artifact.markdown.clear();
  }
  function finish(pages, targets) {
    for (const { check, run } of runs) {
      // Hreflang completeness needs the noindex paths from the entire export.
      if (check === hreflangCheck) for (const page of targets) run(check, "page", page);
      if (check.site) run(check, "site", pages);
    }
    return { checks: runs.flatMap(({ evaluations }) => evaluations), issues: sortIssues(runs.flatMap(({ issues }) => issues)) };
  }
  return { checkPage, finish };
}

/**
 * Runs every check over dist/ and returns the artifact report.
 * @param {string} distDir
 * @param {ReturnType<import("../site-context.mjs").loadSiteContext>} ctx
 */
export function checkArtifact(distDir, ctx, { policy, artifact: build, routeAudit = false, visitPage, afterPages } = {}) {
  const files = observeSiteFiles(distDir);
  const mounts = process.env.ENTER_SEO_MOUNTS?.split(",").filter(Boolean) ?? [];
  const entries = listPages(distDir);
  const artifact = { distDir, markdown: new Map(), noindexPaths: new Set() };
  const links = new Set();
  // The build gate checks pages as it generates their markdown. Route audits
  // first need the whole inventory, so only re-open selected documents below.
  let runs = routeAudit ? null : artifactChecks(ctx, artifact, entries.length);
  const pages = entries.map(entry => {
    const parsed = readArtifactPage(distDir, entry, ctx);
    const { document, head, ...page } = parsed;
    visitPage?.(entry, document, head);
    if (head.noindex) artifact.noindexPaths.add(pathKey(page.path));
    if (ctx.root && ctx.origin && !head.noindex && links.size <= 1024) {
      for (const node of document.querySelectorAll("a[href]")) {
        const url = URL.parse(node.getAttribute("href"), ctx.origin + page.path);
        if (url?.origin === ctx.origin && !url.search && !url.username && !url.password) links.add(url.pathname);
        if (links.size > 1024) break;
      }
    }
    runs?.checkPage(parsed);
    const { jsonLd, ...headFacts } = head;
    // Copy parser strings that can otherwise keep the full HTML alive.
    return structuredClone({ ...page, head: headFacts, structuredData: jsonLd.length });
  });
  afterPages?.();

  const report = {
    schema_version: 1,
    scope: "artifact",
    generated_at: new Date().toISOString(),
    generator: { name: "enter-seo-check", version: SEO_CHECKER_VERSION },
    source: { commit: ctx.sourceCommit ?? null },
    site: {
      origin: ctx.origin,
      origin_source: ctx.originSource,
      environment: ctx.environment,
      indexable: ctx.indexable,
      ...(ctx.siteIndexing === "noindex" ? { seo_disabled: true } : {}),
      languages: ctx.languages,
      fallback_language: ctx.fallbackLanguage,
    },
    coverage: { target_pages: pages.length, checked_pages: pages.length, coverage_complete: true },
    files,
    pages: pages.map((page) => ({
      path: page.path,
      ...(page.isEntry ? { language_entry: true } : {}),
      file: page.file,
      route_id: page.head.routeId,
      page_name: page.head.pageName,
      lang: page.head.lang,
      title: page.head.title,
      description: page.head.description,
      canonical: page.head.canonical,
      indexing: page.head.noindex ? "noindex" : "index",
      ...(page.head.indexingIntent === "noindex" ? { seo_disabled: true } : {}),
      og_image: page.head.ogImage,
      og_title: page.head.ogTitle,
      og_description: page.head.ogDescription,
      og_site_name: page.head.ogSiteName,
      structured_data: page.structuredData,
      issue_count: 0,
    })),
    score: auditScore(null, "artifact", ctx),
  };
  if (ctx.root) {
    report.route_inventory = discoverRoutes({ root: ctx.root, report, policy, artifact: build, links, mounts });
  }
  // Sitemap and alternate-language checks need the full export. Per-page
  // rules use the same eligible paths as the browser and scoring engines.
  let pageTargets = pages;
  if (routeAudit) {
    const selected = new Set(staticAuditPlan(report, policy, mounts).paths);
    pageTargets = pages.filter(page => selected.has(page.path));
    runs = artifactChecks(ctx, artifact, pageTargets.length);
    for (const entry of pageTargets) runs.checkPage(readArtifactPage(distDir, entry, ctx));
  }
  const { checks, issues } = runs.finish(pages, pageTargets);
  report.issues = issues;
  report.checks = [...checks, ...unassessedBrowserChecks(pageTargets.map(page => page.path))];
  report.summary = summarize(report.issues);
  const byPath = new Map(report.pages.map(page => [page.path, page]));
  for (const issue of report.issues) {
    const page = byPath.get(issue.page);
    if (page) page.issue_count++;
  }
  report.engineering = engineeringFindings(report);
  return report;
}

/**
 * Replaces the issues of one source (e.g. "browser") in a report and recomputes
 * summary, per-page issue counts and the score. Static issues have no source.
 */
export function mergeIssues(report, issues, source) {
  const kept = report.issues.filter((item) => item.source !== source);
  const merged = sortIssues([...kept, ...issues.map((item) => ({ ...item, source }))]);
  const updated = {
    ...report,
    issues: merged,
    summary: summarize(merged),
    pages: report.pages.map((page) => ({ ...page, issue_count: merged.filter((item) => item.page === page.path).length })),
    score: auditScore(report.audit, report.scope, report.site),
  };
  updated.engineering = engineeringFindings(updated);
  return updated;
}
