// Build gate: the few SEO defects that fail a build instead of only appearing
// in the report (BUILD_GATE_RULES). It reads the exported HTML alone, so the
// platform can run it on an artifact without the project's configuration.
//
// Pages are judged by what they would be once published. Preview builds mark
// every page noindex, so buildPageMetadata records the page's own intent in
// <meta name="enter-indexing">. New default-language layouts also identify
// their public root independently of its page-level robots setting. Artifacts
// without either signal can still prove indexability with explicit robots metadata.

import { listPages, parsePage, readHead } from "../pages.mjs";
import { makeIssue } from "./catalogue.mjs";
import { templateHero, templatePlaceholderText } from "./checks/document.mjs";
import { loadingPlaceholder, readableText } from "./dom.mjs";

const FIXES = {
  "route.unregistered": "Register the route in src/seo/routes.ts and export generateMetadata with buildPageMetadata from its page.tsx. Without it the page is published with no title of its own, no canonical URL and no sitemap entry. Use access: \"restricted\" or indexing: \"noindex\" there when the page must stay out of search.",
  "content.empty": "Render the page's text on the server so it is in the exported HTML: load the data in the server component (dynamic routes: entries() and generateStaticParams) and keep client components for interaction. If the page is private or only works after sign-in, set its route to access: \"restricted\" or indexing: \"noindex\" in src/seo/routes.ts instead.",
};
FIXES["content.loading_only"] = FIXES["content.empty"];
FIXES["content.template_placeholder"] = "The site has its own pages but still carries the template's name or description. Set site.name, default_title, title_template and description in seo.config.json, and common.appName, seo.home.title and seo.home.description in every public/locales/*.json, to the site's real name and summary.";

export function buildGatePage(page, document, head) {
  const { routeId, publicRoot, indexingIntent } = head;
  const facts = {
    ...page, routeId, publicRoot, indexingIntent,
    isNextPage: Boolean(document.querySelector('script[src*="/_next/"]')),
    declaresIndex: !head.noindex && /(?:^|[,\s])index(?=$|[,\s])/i.test(head.robots),
    templateHome: routeId === "home" && templateHero(document),
  };
  if (!routeId || indexingIntent !== "index") return structuredClone(facts);
  const empty = !readableText(document);
  return structuredClone({ ...facts, empty, loading: !empty && loadingPlaceholder(document), placeholders: templatePlaceholderText(head, document).join("; ") });
}

export function checkBuildGate(distDir) {
  return buildGateIssues(listPages(distDir).map(page => {
    const { document } = parsePage(distDir, page.file);
    return buildGatePage(page, document, readHead(document));
  }));
}

export function buildGateIssues(pages) {
  // The root layout identifies an unprefixed public homepage independently of
  // page registration. Older templates can still have a language chooser at /.
  const sitePublic = pages.some((page) => page.indexingIntent === "index" ||
    (page.isNextPage && (page.publicRoot || page.declaresIndex)));
  // The starter may have a language chooser or several localized copies of
  // its homepage. Neither a second real route nor a customized home is blank.
  const appPages = pages.filter((page) => page.routeId || page.isNextPage);
  const homes = appPages.filter((page) => page.routeId === "home");
  const untouched = homes.length > 0 && homes.every((page) => page.templateHome) &&
    appPages.every((page) => page.routeId === "home" || (page.path === "/" && !page.routeId && !page.publicRoot));
  const issues = [];
  const add = (ruleId, page, evidence) => issues.push(makeIssue(ruleId, { page: page.path, file: page.file, ...(evidence ? { evidence } : {}) }));
  for (const page of pages) {
    if (!page.routeId) {
      // "/" may be the language entry page; files copied from public/ are not Next pages.
      if (sitePublic && (page.path !== "/" || page.publicRoot || page.declaresIndex) && page.isNextPage) add("route.unregistered", page);
      continue;
    }
    if (page.empty) add("content.empty", page);
    else if (page.loading) add("content.loading_only", page, page.loading);
    if (!untouched && page.placeholders) add("content.template_placeholder", page, page.placeholders);
  }
  return issues;
}

/** Throws one compiler-style diagnostic per finding, followed by the fix for each rule. */
export function assertBuildGate(issues) {
  if (!issues.length) return;
  const lines = issues.map((issue) => `${issue.file}:1:1: error [${issue.rule_id}] ${issue.page}: ${issue.evidence || issue.message}`);
  const fixes = [...new Set(issues.map((issue) => issue.rule_id))].map((ruleId) => `[${ruleId}] ${FIXES[ruleId]}`);
  throw new Error(`\n${lines.join("\n")}\n${fixes.join("\n")}\nFix the pages, then rebuild.`);
}
