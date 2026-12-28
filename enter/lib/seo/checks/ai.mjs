// AI-readability checks: Markdown twins, AI usage signals, llms.txt.

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { markdownBody, wantsMarkdownTwin } from "../../markdown.mjs";
import { markdownFileFor } from "../../pages.mjs";

const LIST_HEADING = /^[ \t]*(?:[-*+]|\d+[.)])[ \t]+(?:.*?[ \t])?#{1,6}[ \t]+\p{L}/mu;
const LINK_THEN_LINK = /\]\((?:[^()\n]|\([^()\n]*\))*\)[ \t]*(?:\[|!\[)/;

function hasReadabilityGap(body) {
  // Strip inline code and fenced blocks so examples never trigger the warning.
  const plain = body
    .replace(/^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\1[ \t]*$/gm, "")
    .replace(/(`+)(?:(?!\1).)*\1/g, "");
  return LINK_THEN_LINK.test(plain) || LIST_HEADING.test(plain);
}

export const markdownCheck = {
  name: "markdown",
  applies: { page: (page) => !page.isEntry || "language_entry_page" },
  rules: ["ai.markdown.missing", "ai.markdown.empty", "ai.markdown.noindex_twin", "ai.markdown.readability"],
  page({ head, file, path: pathname }, ctx, artifact, add) {
    const markdownFile = markdownFileFor(file);
    const markdown = artifact.markdown.get(markdownFile);
    if (!wantsMarkdownTwin(head, ctx, pathname)) {
      if (markdown !== undefined) add("ai.markdown.noindex_twin", { evidence: markdownFile });
      return;
    }
    if (markdown === undefined) add("ai.markdown.missing", { evidence: markdownFile });
    else {
      const body = markdownBody(markdown);
      if (!body) add("ai.markdown.empty", { evidence: markdownFile });
      else if (hasReadabilityGap(body)) add("ai.markdown.readability", { evidence: markdownFile });
    }
  },
};

export const aiSignalCheck = {
  name: "ai-signals",
  applies: { site: true },
  rules: ["ai.content_signal.missing", "ai.llms_txt.disabled"],
  site(pages, ctx, { distDir }, add) {
    const headersFile = path.join(distDir, "_headers");
    if (!existsSync(headersFile) || !/Content-Signal:/i.test(readFileSync(headersFile, "utf8"))) add("ai.content_signal.missing");
    if (!ctx.ai.llms_txt) add("ai.llms_txt.disabled");
  },
};

export const aiChecks = [markdownCheck, aiSignalCheck];
