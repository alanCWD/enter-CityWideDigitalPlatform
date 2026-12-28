// HTML -> Markdown for AI readers. Converts the page's main content (falling
// back to <body>) and keeps headings, lists, links, images, tables, quotes
// and code. Navigation chrome, scripts and hidden nodes are dropped.

import { renderPolicyAllowsSeo } from "./render-policy-values.mjs";

const DROP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "SVG", "CANVAS", "IFRAME", "SELECT", "BUTTON", "FORM", "INPUT", "TEXTAREA"]);
const CHROME = new Set(["NAV", "HEADER", "FOOTER", "ASIDE"]);
const BLOCK = new Set([
  "HEADER", "FOOTER", "NAV", "ASIDE", "P", "DIV", "SECTION", "ARTICLE", "MAIN", "UL", "OL", "LI", "H1", "H2", "H3", "H4", "H5", "H6",
  "BLOCKQUOTE", "PRE", "TABLE", "HR", "FIGURE", "FIGCAPTION", "DL", "DT", "DD", "ADDRESS", "DETAILS", "SUMMARY",
]);

const EXCLUDED = '[hidden],[aria-hidden="true"],[data-enter-md="ignore"]';

function isHidden(node) {
  return node.hasAttribute?.("hidden") || node.getAttribute?.("aria-hidden") === "true" || node.getAttribute?.("data-enter-md") === "ignore";
}

function isExcluded(node) {
  return Boolean(node?.closest?.(EXCLUDED));
}

function absolutize(url, origin) {
  if (!url) return "";
  if (/^(https?:|mailto:|tel:|#)/i.test(url)) return url;
  if (!origin) return url;
  return `${origin}${url.startsWith("/") ? "" : "/"}${url}`;
}

function escapeInline(text) {
  return text.replace(/([\\`*_[\]])/g, "\\$1");
}

function collapse(text) {
  return text.replace(/[ \t\r\n\f]+/g, " ");
}

function visibleText(node, br = "") {
  let out = "";
  for (const child of node.childNodes) {
    if (child.nodeType === 3) out += child.textContent;
    else if (child.nodeType === 1 && child.tagName === "BR") out += br;
    else if (child.nodeType === 1 && !isHidden(child) && !DROP.has(child.tagName)) out += visibleText(child, br);
  }
  return out;
}

// Backslashes are literal inside code spans, so backtick runs must be fenced
// with a longer run instead of escaped.
function codeSpan(node) {
  const content = visibleText(node, " ").replace(/\n/g, " ").trim();
  if (!content) return "";
  const fence = "`".repeat(Math.max(0, ...(content.match(/`+/g) || []).map((run) => run.length)) + 1);
  const pad = content.startsWith("`") || content.endsWith("`") ? " " : "";
  return `${fence}${pad}${content}${pad}${fence}`;
}

function inlineElement(child, ctx) {
  const tag = child.tagName;
  if (tag === "BR") return "  \n";
  if (tag === "STRONG" || tag === "B") return wrap(inline(child.childNodes, ctx), "**");
  if (tag === "EM" || tag === "I") return wrap(inline(child.childNodes, ctx), "*");
  if (tag === "CODE") return codeSpan(child);
  if (tag === "A") {
    const text = inline(child.childNodes, ctx).trim();
    const href = absolutize(child.getAttribute("href"), ctx.origin);
    return href && text ? `[${text}](${href})` : text;
  }
  if (tag === "IMG") {
    const alt = escapeInline(child.getAttribute("alt") || "");
    const src = absolutize(child.getAttribute("src"), ctx.origin);
    return src && !src.startsWith("data:") ? `![${alt}](${src})` : "";
  }
  if (BLOCK.has(tag)) return ` ${blocks(child, ctx).join(" ")} `;
  return inline(child.childNodes, ctx);
}

// Word boundaries also cover CJK text, closing punctuation and currency
// symbols in any script.
const WORD_END = /(?:[\p{L}\p{N}*”"’)\]」』】》]|\p{Sc})$/u;
const WORD_START = /^(?:[\p{L}\p{N}*]|\p{Sc}|!?\[)/u;
const FORMATTED = new Set(["STRONG", "B", "EM", "I", "CODE", "A", "IMG"]);

// A formatted element is an independent control or field; adjacent formatted
// elements and formatted-then-plain controls need a boundary. Two plain spans
// are treated as one word split for styling (for example, Enter+prise), while
// a price/label span such as ¥9 is a field.
function isBoundary(child) {
  return FORMATTED.has(child.tagName)
    || (child.tagName === "SPAN" && (Boolean(child.querySelector("strong, b, em, i, code, a, img"))
      || /\p{Sc}/u.test(child.textContent || "")));
}

// Separate independent controls and list fields, without splitting words
// styled with multiple spans or inserting spaces before punctuation.
function inline(nodes, ctx) {
  let out = "";
  let previousBoundary = false;
  let previousText = "";
  for (const child of nodes) {
    if (child.nodeType === 3) {
      const raw = escapeInline(collapse(child.textContent || ""));
      const text = raw.trim();
      if (!text) {
        out += raw;
        continue;
      }
      if (previousBoundary && !/\s$/.test(out) && !/^\s/.test(raw)
        && WORD_END.test(out) && WORD_START.test(text) && !joinsNumber(out, text, previousText)) out += " ";
      out += raw;
      previousBoundary = true;
      previousText = text;
      continue;
    }
    if (child.nodeType !== 1 || DROP.has(child.tagName) || isHidden(child)) continue;
    const text = inlineElement(child, ctx);
    if (!text) continue;
    const boundary = isBoundary(child);
    if (previousBoundary && (boundary || child.tagName === "SPAN")
      && WORD_END.test(out) && WORD_START.test(text) && !joinsNumber(out, text, previousText)) out += " ";
    out += text;
    previousBoundary = boundary;
    previousText = text;
  }
  return out;
}

// Keep a number glued to a suffix or following digits: 1+st, 123+456, **1**+st.
function joinsNumber(left, right, previousText) {
  const bare = left.replace(/[*_`\\]/g, "");
  return /^\d+$/.test(previousText.replace(/[*_`\\]/g, "").trim())
    && /\d$/.test(bare) && /^(?:\d|[A-Za-z])/.test(right);
}

function wrap(text, mark) {
  const trimmed = text.trim();
  return trimmed ? `${mark}${trimmed}${mark}` : "";
}

function list(node, ctx) {
  const lines = [];
  const ordered = node.tagName === "OL";
  const start = Number.parseInt(node.getAttribute("start"), 10);
  let index = Number.isNaN(start) ? 1 : start;
  for (const item of node.children) {
    if (item.tagName !== "LI" || isHidden(item)) continue;
    const parts = blocks(item, { ...ctx, inItem: true, ordinal: ordered ? index : undefined });
    if (!parts.length) continue;
    const marker = ordered ? `${index++}. ` : "- ";
    const indent = " ".repeat(marker.length);
    // Preserve interleaved paragraphs and sublists in DOM order. Indent
    // continuation blocks relative to the marker, including double digits.
    const text = parts.reduce((result, part) => {
      if (!result) return part;
      const separator = /^(?:- |\d+\. )/.test(part) ? "\n" : "\n\n";
      return result + separator + part;
    }, "");
    lines.push(marker + text.replace(/\n(?=.)/g, "\n" + indent));
  }
  return lines.join("\n");
}

function table(node, ctx) {
  const rows = [...node.querySelectorAll("tr")]
    .filter(row => row.closest("table") === node && !isHidden(row) && !isHidden(row.parentElement))
    .map(row => [...row.children].map(cell => isHidden(cell) ? "" :
      inline(cell.childNodes, ctx).replace(/\|/g, "\\|").replace(/\s+/g, " ").trim()));
  if (rows.length === 0) return "";
  const width = Math.max(...rows.map((row) => row.length));
  const pad = (row) => [...row, ...Array(width - row.length).fill("")];
  const [head, ...body] = rows.map(pad);
  return [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...body.map((row) => `| ${row.join(" | ")} |`)].join("\n");
}

function blocks(node, ctx) {
  const out = [];
  let buffer = [];
  const flush = () => {
    if (!buffer.length) return;
    const text = inline(buffer, ctx).replace(/[ \t]+/g, " ").trim();
    if (text) out.push(text);
    buffer = [];
  };
  for (const child of node.childNodes) {
    if (child.nodeType === 3) {
      buffer.push(child);
      continue;
    }
    if (child.nodeType !== 1 || DROP.has(child.tagName) || isHidden(child)) continue;
    // Outside <main>, only the page-level <header> is chrome; a <header>
    // wrapped in page content (section, article, or a layout div) is content.
    if (ctx.dropChrome && CHROME.has(child.tagName) && (child.tagName !== "HEADER" || child.parentElement?.tagName === "BODY")) continue;
    const tag = child.tagName;
    if (!BLOCK.has(tag)) {
      const ordinalSpan = ctx.ordinal !== undefined && tag === "SPAN" && /^\d+$/.test(child.textContent.trim())
        && Number(child.textContent) === ctx.ordinal && !out.length
        && !buffer.some((n) => n.nodeType === 3 ? Boolean(n.textContent.trim()) : true)
        && (node.tagName === "LI" || ctx.inItem);
      if (ordinalSpan) continue;
      buffer.push(child);
      continue;
    }
    flush();
    if (/^H[1-6]$/.test(tag)) {
      const text = inline(child.childNodes, ctx).replace(/\s+/g, " ").trim();
      if (text) out.push(ctx.inItem ? wrap(text, "**") : `${"#".repeat(Number(tag[1]))} ${text}`);
    } else if (tag === "UL" || tag === "OL") {
      const text = list(child, ctx);
      if (text) out.push(text);
    } else if (tag === "PRE") {
      out.push(`\`\`\`\n${visibleText(child, "\n").replace(/\n$/, "")}\n\`\`\``);
    } else if (tag === "BLOCKQUOTE") {
      const inner = blocks(child, ctx).join("\n\n");
      if (inner) out.push(inner.split("\n").map((line) => `> ${line}`).join("\n"));
    } else if (tag === "TABLE") {
      const rendered = table(child, ctx);
      if (rendered) out.push(rendered);
    } else if (tag === "HR") {
      out.push("---");
    } else {
      out.push(...blocks(child, ctx));
    }
  }
  flush();
  return out;
}

function yamlString(value) {
  return JSON.stringify(String(value));
}

/**
 * @param {Document} document parsed page
 * @param {{ origin: string|null, head: ReturnType<import("./pages.mjs").readHead> }} options
 */
export function pageToMarkdown(document, { origin, head }) {
  const main = [...document.querySelectorAll("main")].find((node) => !isExcluded(node));
  const root = main || document.body;
  const body = root && !isExcluded(root) ? blocks(root, { origin, dropChrome: !main }).join("\n\n") : "";

  const frontmatter = [
    "---",
    `title: ${yamlString(head.title)}`,
    head.description ? `description: ${yamlString(head.description)}` : null,
    head.ogImage ? `image: ${yamlString(head.ogImage)}` : null,
    head.canonical ? `url: ${yamlString(head.canonical)}` : null,
    head.lang ? `lang: ${yamlString(head.lang)}` : null,
    "---",
  ].filter(Boolean);

  const structured = head.jsonLd
    .map((raw) => {
      try {
        return `\`\`\`json\n${JSON.stringify(JSON.parse(raw), null, 2)}\n\`\`\``;
      } catch {
        return null;
      }
    })
    .filter(Boolean);

  return `${[frontmatter.join("\n"), body, ...structured].filter(Boolean).join("\n\n")}\n`;
}

/** Body text after frontmatter and JSON-LD fences; empty means nothing readable. */
export function markdownBody(markdown) {
  return markdown
    .replace(/^---[\s\S]*?---\n?/, "")
    .replace(/```json[\s\S]*?```/g, "")
    .trim();
}

// Preview can inspect a public page's twin even when the environment marks all
// HTML noindex. Explicit route and site restrictions apply in every environment.
export function wantsMarkdownTwin(head, ctx, pathname) {
  if (!renderPolicyAllowsSeo(ctx.renderPolicy, pathname) || ctx.siteIndexing === "noindex") return false;
  if (ctx.environment === "production") return ctx.indexable && !head.noindex;
  return ctx.seo?.route_overrides?.[head.routeId]?.[head.lang]?.indexing !== "noindex";
}
