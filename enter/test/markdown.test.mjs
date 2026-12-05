import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { markdownBody, pageToMarkdown } from "../lib/markdown.mjs";
import { readHead } from "../lib/pages.mjs";

const html = `<!DOCTYPE html><html lang="en"><head><title>About | Studio</title>
<meta name="description" content="Who we are"/><link rel="canonical" href="https://s.example/en/about"/>
<link rel="alternate" hrefLang="zh-CN" href="https://s.example/zh-CN/about"/>
<meta property="og:image" content="https://s.example/og.png"/>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Studio"}</script>
</head><body><header><nav><a href="/en">Home</a></nav></header>
<main><h1>About <em>us</em></h1><p>We build <a href="/en/work">sites</a> &amp; apps.</p>
<ul><li>One</li><li>Two<ul><li>Nested</li></ul></li></ul>
<img src="/team.png" alt="Team photo"/><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2|3</td></tr></table>
<pre>code line</pre><script>ignored()</script><div hidden>secret</div></main>
<footer>footer text</footer></body></html>`;

test("converts main content with frontmatter and JSON-LD", () => {
  const { document } = parseHTML(html);
  const head = readHead(document);
  assert.equal(head.alternates["zh-CN"], "https://s.example/zh-CN/about");
  const markdown = pageToMarkdown(document, { origin: "https://s.example", head });
  assert.match(markdown, /^---\ntitle: "About \| Studio"\ndescription: "Who we are"\nimage: "https:\/\/s\.example\/og\.png"\nurl: "https:\/\/s\.example\/en\/about"\nlang: "en"\n---/);
  assert.match(markdown, /# About \*us\*/);
  assert.match(markdown, /We build \[sites\]\(https:\/\/s\.example\/en\/work\) & apps\./);
  assert.match(markdown, /- One\n- Two\n  - Nested/);
  assert.match(markdown, /!\[Team photo\]\(https:\/\/s\.example\/team\.png\)/);
  assert.match(markdown, /\| A \| B \|\n\| --- \| --- \|\n\| 1 \| 2\\\|3 \|/);
  assert.match(markdown, /```\ncode line\n```/);
  assert.match(markdown, /"@type": "Organization"/);
  assert.doesNotMatch(markdown, /Home|footer text|ignored|secret/);
});

test("markdownBody ignores frontmatter and structured data", () => {
  assert.equal(markdownBody(`---\ntitle: "x"\n---\n\n\`\`\`json\n{}\n\`\`\`\n`), "");
  assert.equal(markdownBody(`---\ntitle: "x"\n---\n\n# Hi\n`), "# Hi");
});
