import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { injectBreadcrumbs } from "../lib/breadcrumbs.mjs";

const origin = "https://s.example";
const ctx = { origin, languages: ["en", "zh-CN"], fallbackLanguage: "en", seo: { site: { name: "Studio", locales: { "zh-CN": { name: "工作室" } } } } };

function html({ pagePath, title, h1, extraHead = "", robots = "index, follow" }) {
  return `<!DOCTYPE html><html><head><title>${title}</title><meta name="robots" content="${robots}"/><link rel="canonical" href="${origin}${pagePath}"/>${extraHead}</head><body><main>${h1 ? `<h1>${h1}</h1>` : ""}<p>x</p></main></body></html>`;
}

function dist(pages) {
  const dir = mkdtempSync(path.join(tmpdir(), "enter-crumbs-"));
  for (const [file, content] of Object.entries(pages)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), content);
  }
  return dir;
}

function crumbs(dir, file) {
  const match = /<script type="application\/ld\+json">(.*?)<\/script>/.exec(readFileSync(path.join(dir, file), "utf8"));
  return match ? JSON.parse(match[1]) : null;
}

test("nested pages get a trail of their exported ancestors", () => {
  const dir = dist({
    "index.html": html({ pagePath: "/", title: "Studio" }),
    "en/index.html": html({ pagePath: "/en/", title: "Studio home", h1: "Welcome" }),
    "en/blog/index.html": html({ pagePath: "/en/blog/", title: "Blog | Studio", h1: "Journal" }),
    "en/blog/first-post/index.html": html({ pagePath: "/en/blog/first-post/", title: "First post | Studio", h1: "Our first post" }),
    "en/about/index.html": html({ pagePath: "/en/about/", title: "About | Studio", h1: "About" }),
    "zh-CN/index.html": html({ pagePath: "/zh-CN/", title: "首页", h1: "欢迎" }),
    "zh-CN/blog/a/index.html": html({ pagePath: "/zh-CN/blog/a/", title: "文章", h1: "第一篇" }),
  });
  assert.equal(injectBreadcrumbs(dir, ctx), 2);

  const post = crumbs(dir, "en/blog/first-post/index.html");
  assert.equal(post["@type"], "BreadcrumbList");
  assert.deepEqual(
    post.itemListElement.map((item) => [item.position, item.name, item.item]),
    [
      [1, "Studio", `${origin}/en/`],
      [2, "Journal", `${origin}/en/blog/`],
      [3, "Our first post", `${origin}/en/blog/first-post/`],
    ],
  );
  // A missing intermediate page is skipped; the localized site name names the home.
  assert.deepEqual(crumbs(dir, "zh-CN/blog/a/index.html").itemListElement.map((item) => item.name), ["工作室", "第一篇"]);
  // One level below the language home and the entry page get none.
  assert.equal(crumbs(dir, "en/about/index.html"), null);
  assert.equal(crumbs(dir, "en/index.html"), null);
});

test("existing breadcrumbs, noindex pages and builds without an origin are left alone", () => {
  const own = '<script type="application/ld+json">{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[]}</script>';
  const pages = {
    "en/index.html": html({ pagePath: "/en/", title: "Home", h1: "Home" }),
    "en/docs/index.html": html({ pagePath: "/en/docs/", title: "Docs", h1: "Docs" }),
    "en/docs/a/index.html": html({ pagePath: "/en/docs/a/", title: "A", h1: "A", extraHead: own }),
    "en/docs/b/index.html": html({ pagePath: "/en/docs/b/", title: "B", h1: "B", robots: "noindex, follow" }),
  };
  const dir = dist(pages);
  assert.equal(injectBreadcrumbs(dir, ctx), 0);
  assert.equal(readFileSync(path.join(dir, "en/docs/a/index.html"), "utf8"), pages["en/docs/a/index.html"]);
  assert.equal(injectBreadcrumbs(dist(pages), { ...ctx, origin: null }), 0);
});

test("titles are escaped inside the script", () => {
  const dir = dist({
    "en/index.html": html({ pagePath: "/en/", title: "Home", h1: "Home" }),
    "en/a/index.html": html({ pagePath: "/en/a/", title: "A", h1: "A" }),
    "en/a/b/index.html": html({ pagePath: "/en/a/b/", title: "B", h1: "&lt;/script&gt;&lt;b&gt;x" }),
  });
  injectBreadcrumbs(dir, ctx);
  const raw = readFileSync(path.join(dir, "en/a/b/index.html"), "utf8");
  assert.ok(!raw.includes("</script><b>"));
  assert.equal(crumbs(dir, "en/a/b/index.html").itemListElement.at(-1).name, "</script><b>x");
});
