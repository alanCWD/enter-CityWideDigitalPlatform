// Mandatory artifact validation shared by template builds and the platform's
// artifact gate: raw translation keys in metadata, then the build gate
// (lib/seo/gate.mjs). Both use the SEO panel's rules, without running a build.

import { isMain } from "./lib/cli.mjs";
import path from "node:path";
import { listPages, parsePage, readHead } from "./lib/pages.mjs";
import { makeIssue } from "./lib/seo/catalogue.mjs";
import { untranslatedKeyCheck } from "./lib/seo/checks/metadata.mjs";
import { assertBuildGate, buildGateIssues, buildGatePage } from "./lib/seo/gate.mjs";

function checkPages(distDir, visitPage) {
  const issues = [];
  for (const page of listPages(distDir)) {
    const { document } = parsePage(distDir, page.file);
    const head = readHead(document);
    untranslatedKeyCheck.page({ document, head }, {}, {}, (ruleId, details) => {
      issues.push(makeIssue(ruleId, { evidence: structuredClone(details.evidence), page: page.path, file: page.file }));
    });
    visitPage?.(page, document, head);
  }
  return issues;
}

export function checkMetadataTranslations(distDir) {
  return checkPages(distDir);
}

export function assertMetadataTranslations(issues) {
  const untranslated = issues.filter((issue) => issue.rule_id === "content.untranslated_key");
  if (!untranslated.length) return;
  const details = untranslated.map((issue) => `${issue.file || issue.page}:1:1: error [content.untranslated_key] ${issue.page}: ${issue.evidence}`).join("\n");
  throw new Error(`\n${details}\nAdd the missing title/description keys to public/locales/<lang>.json or fix the metadata reference, then rebuild. Keep the site's real name and copy; never publish raw translation keys.`);
}

if (isMain(import.meta.url)) {
  const distArg = process.argv.find((arg) => arg.startsWith("--dist="));
  const distDir = path.resolve(distArg ? distArg.slice("--dist=".length) : "dist");
  let issues;
  let gate;
  try {
    const gatePages = [];
    issues = checkPages(distDir, (page, document, head) => {
      gatePages.push(buildGatePage(page, document, head));
    });
    gate = buildGateIssues(gatePages);
  } catch (error) {
    console.error(`enter metadata check could not run: ${error.message}`);
    process.exit(125);
  }
  try {
    assertMetadataTranslations(issues);
    assertBuildGate(gate);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
