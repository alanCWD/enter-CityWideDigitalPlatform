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
import { BROWSER_CHECKS, evaluation, unassessedBrowserChecks } from "./evaluations.mjs";
import { observeSiteFiles } from "./site-files.mjs";
import { createCheckProgress } from "./progress.mjs";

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

function scanArtifact(distDir, ctx, { visitPage, afterPages }) {
  const entries = listPages(distDir);
  const artifact = { distDir, markdown: new Map(), noindexPaths: new Set() };
  const root = process.env.ENTER_SEO_PROGRESS_FILE && !ctx.defaultLocaleAtRoot && entries.find(page => page.path === "/");
  // Progress needs the root's entry status up front. Reuse its parse in order.
  let parsedRoot = root ? readArtifactPage(distDir, root, ctx) : null;
  const entryCount = parsedRoot?.isEntry ? 1 : 0;
  const planned = CHECKS.reduce((count, check) => count + (check.page ? entries.length : 0) + (check.site ? 1 : 0), 0) + BROWSER_CHECKS.length * (entries.length - entryCount);
  const progress = createCheckProgress({ root: ctx.root, phase: "build_and_checks", total: planned });
  const runs = CHECKS.map(check => ({ check, ...collectChecks(ctx, artifact, { onCheck: progress.receipt }, structuredClone) }));
  const pageRuns = runs.filter(({ check }) => check.page && check !== hreflangCheck);
  const pages = entries.map(entry => {
    const parsed = entry === root ? parsedRoot : readArtifactPage(distDir, entry, ctx);
    if (entry === root) parsedRoot = null;
    const { document, head, ...page } = parsed;
    visitPage?.(entry, document, head);
    const { file, path: pagePath } = entry;
    const markdownFile = markdownFileFor(file);
    const markdownPath = path.join(distDir, markdownFile);
    if (existsSync(markdownPath)) artifact.markdown.set(markdownFile, readFileSync(markdownPath, "utf8"));
    if (head.noindex) artifact.noindexPaths.add(pathKey(pagePath));
    for (const { check, run } of pageRuns) run(check, "page", parsed);
    artifact.markdown.clear();
    const { jsonLd, ...headFacts } = head;
    // Copy parser strings that can otherwise keep the full HTML alive.
    return structuredClone({ ...page, head: headFacts, structuredData: jsonLd.length });
  });
  afterPages?.();
  for (const { check, run } of runs) {
    // Hreflang completeness needs the noindex paths from the entire export.
    if (check === hreflangCheck) for (const page of pages) run(check, "page", page);
    if (check.site) run(check, "site", pages);
  }
  return { pages, checks: runs.flatMap(({ evaluations }) => evaluations), issues: sortIssues(runs.flatMap(({ issues }) => issues)) };
}

/**
 * Runs every check over dist/ and returns the artifact report.
 * @param {string} distDir
 * @param {ReturnType<import("../site-context.mjs").loadSiteContext>} ctx
 */
export function checkArtifact(distDir, ctx, scan = {}) {
  const files = observeSiteFiles(distDir);
  const { pages, checks, issues } = scanArtifact(distDir, ctx, scan);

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
      languages: ctx.languages,
    },
    coverage: { target_pages: pages.length, checked_pages: pages.length, coverage_complete: true },
    files,
    checks: [...checks, ...unassessedBrowserChecks(pages.map(page => page.path))],
    pages: pages.map((page) => ({
      path: page.path,
      file: page.file,
      route_id: page.head.routeId,
      page_name: page.head.pageName,
      lang: page.head.lang,
      title: page.head.title,
      description: page.head.description,
      canonical: page.head.canonical,
      indexing: page.head.noindex ? "noindex" : "index",
      og_image: page.head.ogImage,
      og_title: page.head.ogTitle,
      og_description: page.head.ogDescription,
      og_site_name: page.head.ogSiteName,
      structured_data: page.structuredData,
      issue_count: issues.filter((item) => item.page === page.path).length,
    })),
    summary: summarize(issues),
    score: auditScore(null, "artifact", ctx),
    issues,
  };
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
