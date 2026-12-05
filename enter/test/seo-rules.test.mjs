import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { BROWSER_RULES } from "../lib/browser-metrics.mjs";
import { RUNTIME_RULES } from "../lib/runtime-seo.mjs";
import { CHECKS, checkArtifact, displayLength, RULES } from "../lib/seo-rules.mjs";
import { looksLikeTranslationKey } from "../lib/seo/checks/metadata.mjs";

const origin = "https://s.example";

const switcherLinks = '<ul><li><a href="/en/" hrefLang="en">English</a></li><li><a href="/zh-CN/" hrefLang="zh-CN">简体中文</a></li></ul>';

function page({ lang = "en", path: pagePath, title, description, robots = "index, follow", body, extraHead = "", langLinks = switcherLinks, routeId = "home" }) {
  const routeMeta = routeId ? `<meta name="enter-route" content="${routeId}"/>` : "";
  return `<!DOCTYPE html><html lang="${lang}"><head><title>${title}</title>${routeMeta}
<meta name="description" content="${description}"/><meta name="robots" content="${robots}"/>
<link rel="canonical" href="${origin}${pagePath}"/>
<link rel="alternate" hrefLang="en" href="${origin}/en/"/><link rel="alternate" hrefLang="zh-CN" href="${origin}/zh-CN/"/>
<meta property="og:title" content="${title}"/><meta property="og:description" content="${description}"/>
<meta property="og:url" content="${origin}${pagePath}"/><meta property="og:image" content="${origin}/og.png"/>${extraHead}
</head><body><main>${body}</main>${langLinks}</body></html>`;
}

function fixture({ pages, sitemap = true, robots = true, notFound = true, headers = true, markdown = true }) {
  const dist = mkdtempSync(path.join(tmpdir(), "enter-seo-"));
  for (const [file, html] of Object.entries(pages)) {
    mkdirSync(path.dirname(path.join(dist, file)), { recursive: true });
    writeFileSync(path.join(dist, file), html);
    if (markdown && file !== "index.html") writeFileSync(path.join(dist, file.replace(/\.html$/, ".md")), "---\ntitle: \"t\"\n---\n\n# Body\n");
  }
  if (sitemap) writeFileSync(path.join(dist, "sitemap.xml"), `<urlset><url><loc>${origin}/en/</loc></url><url><loc>${origin}/zh-CN/</loc></url></urlset>`);
  if (robots) writeFileSync(path.join(dist, "robots.txt"), `User-Agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`);
  if (notFound) writeFileSync(path.join(dist, "404.html"), "<html><body>404</body></html>");
  if (headers) writeFileSync(path.join(dist, "_headers"), "/*\n  Content-Signal: search=yes, ai-input=yes, ai-train=no\n");
  return dist;
}

const ctx = {
  environment: "production",
  origin,
  originSource: "platform",
  languages: ["en", "zh-CN"],
  fallbackLanguage: "en",
  indexable: true,
  ai: { search: true, ai_input: true, ai_train: false, llms_txt: true },
};

const longDescription = "A description that is long enough to be a useful search snippet for people.";

test("a healthy artifact has no actionable engineering issues but awaits enter-seo measurements", () => {
  const dist = fixture({
    pages: {
      "en/index.html": page({ path: "/en/", title: "Studio home page", description: longDescription, body: "<h1>Hello</h1><p>World</p>" }),
      "zh-CN/index.html": page({ lang: "zh-CN", path: "/zh-CN/", title: "工作室首页标题", description: "这是一段足够长的中文描述，用于搜索结果摘要展示给用户阅读。", body: "<h1>你好</h1>" }),
    },
  });
  const report = checkArtifact(dist, ctx);
  assert.deepEqual(report.issues.filter((item) => item.level !== "info"), []);
  assert.equal(report.score.total, null);
  assert.equal(report.coverage.checked_pages, 2);
});

test("detects blockers, preview leaks and site file gaps", () => {
  const dist = fixture({
    pages: {
      "en/index.html": page({ path: "/en/", title: "Same", description: "Same", body: "<script>x()</script>", extraHead: "" }),
      "zh-CN/index.html": page({ lang: "en", path: "/zh-CN/", title: "Same", description: "Same", body: "<h1>a</h1><h1>b</h1><h3>c</h3><img src='/a.png'><a>no href</a><div style='opacity:0'>hero</div>", langLinks: "" }),
    },
    sitemap: false,
    notFound: false,
    headers: false,
    markdown: false,
  });
  const report = checkArtifact(dist, { ...ctx, environment: "preview", indexable: false });
  const ids = new Set(report.issues.map((item) => item.rule_id));
  for (const id of [
    "content.empty",
    "meta.robots.preview_indexable",
    "html.lang.mismatch",
    "meta.title.duplicate",
    "semantic.h1.multiple",
    "semantic.heading.skip",
    "semantic.img.alt_missing",
    "perf.img.dimensions_missing",
    "semantic.link.no_href",
    "semantic.lang_links.missing",
    "perf.initial_opacity_zero",
    "site.sitemap.missing",
    "site.not_found.missing",
    "ai.content_signal.missing",
    "ai.markdown.missing",
  ]) {
    assert.ok(ids.has(id), `expected ${id}`);
  }
  assert.equal(report.issues[0].level, "blocker");
  assert.equal(report.score.total, null);
});

test("canonical pointing to another origin is a blocker", () => {
  const html = page({ path: "/en/", title: "Studio home page", description: longDescription, body: "<h1>x</h1>" }).replace(
    `<link rel="canonical" href="${origin}/en/"/>`,
    `<link rel="canonical" href="https://other.example/en/"/>`,
  );
  const dist = fixture({ pages: { "en/index.html": html } });
  const report = checkArtifact(dist, ctx);
  assert.ok(report.issues.some((item) => item.rule_id === "meta.canonical.cross_origin"), JSON.stringify(report.issues.map((i) => i.rule_id)));
});

test("display length counts full-width characters", () => {
  assert.equal(displayLength("中文ab"), 6);
});

test("every language page must link to the other languages", () => {
  const without = checkArtifact(
    fixture({
      pages: {
        "en/index.html": page({ path: "/en/", title: "Studio home page", description: longDescription, body: "<h1>Hello</h1>" }),
        "zh-CN/index.html": page({ lang: "zh-CN", path: "/zh-CN/", title: "工作室首页标题", description: "这是一段足够长的中文描述，用于搜索结果摘要展示给用户阅读。", body: "<h1>你好</h1>", langLinks: "<a href=\"/en/\">English</a>" }),
      },
    }),
    ctx,
  );
  const hit = without.issues.filter((item) => item.rule_id === "semantic.lang_links.missing");
  assert.equal(hit.length, 1, JSON.stringify(hit));
  assert.equal(hit[0].page, "/zh-CN/");
  assert.equal(hit[0].evidence, "en");
});

test("language links are not required on single-language sites", () => {
  const report = checkArtifact(
    fixture({ pages: { "en/index.html": page({ path: "/en/", title: "Studio home page", description: longDescription, body: "<h1>Hello</h1>", langLinks: "" }) } }),
    { ...ctx, languages: ["en"] },
  );
  assert.ok(!report.issues.some((item) => item.rule_id === "semantic.lang_links.missing"));
});

// `both` options apply to the two language pages; `en` options only to the English one.
const healthyPages = (en = "<h1>Hello</h1>", { enHead = "", bothHead = "", zhBody = "<h1>你好</h1>" } = {}) => ({
  "en/index.html": page({ path: "/en/", title: "Studio home page", description: longDescription, body: en, extraHead: enHead + bothHead }),
  "zh-CN/index.html": page({ lang: "zh-CN", path: "/zh-CN/", title: "工作室首页标题", description: "这是一段足够长的中文描述，用于搜索结果摘要展示给用户阅读。", body: zhBody, extraHead: bothHead }),
});

const ids = (report) => new Set(report.issues.map((item) => item.rule_id));

test("hreflang must be reciprocal", () => {
  const oneWay = page({ lang: "zh-CN", path: "/zh-CN/", title: "工作室首页标题", description: "这是一段足够长的中文描述，用于搜索结果摘要展示给用户阅读。", body: "<h1>你好</h1>" }).replace(/<link rel="alternate" hrefLang="en" href="[^"]*"\/>/, "");
  const dist = fixture({ pages: { ...healthyPages(), "zh-CN/index.html": oneWay } });
  const report = checkArtifact(dist, ctx);
  const issue = report.issues.find((item) => item.rule_id === "meta.hreflang.not_reciprocal");
  assert.equal(issue?.page, "/en/");
  assert.equal(ids(checkArtifact(fixture({ pages: healthyPages() }), ctx)).has("meta.hreflang.not_reciprocal"), false);
});

test("hreflang does not require an observed noindex language but still requires an indexable one", () => {
  const english = page({ path: "/en/", title: "Studio home page", description: longDescription, body: "<h1>Hello</h1>" }).replace(`<link rel="alternate" hrefLang="zh-CN" href="${origin}/zh-CN/"/>`, "");
  for (const robots of ["noindex, follow", "index, follow"]) {
    const dist = fixture({ pages: {
      "en/index.html": english,
      "zh-CN/index.html": page({ lang: "zh-CN", path: "/zh-CN/", title: "工作室首页标题", description: longDescription, body: "<h1>你好</h1>", robots }),
    } });
    const issues = checkArtifact(dist, ctx).issues.filter(item => item.rule_id === "meta.hreflang.incomplete" && item.page === "/en/");
    assert.equal(issues.length, robots.startsWith("noindex") ? 0 : 1);
  }
});

test("the language entry page closes the home hreflang cluster only with x-default", () => {
  const entry = page({ path: "/", title: "Studio", description: longDescription, body: "<p>Redirecting</p>" });
  const xDefault = `<link rel="alternate" hrefLang="x-default" href="${origin}/"/>`;
  const closed = fixture({ pages: { ...healthyPages("<h1>Hello</h1>", { bothHead: xDefault }), "index.html": entry } });
  assert.equal(ids(checkArtifact(closed, ctx)).has("meta.hreflang.not_reciprocal"), false);
  const open = fixture({ pages: { ...healthyPages(), "index.html": entry } });
  const flagged = checkArtifact(open, ctx).issues.filter((item) => item.rule_id === "meta.hreflang.not_reciprocal");
  assert.ok(flagged.some((item) => item.page === "/"));
});

test("performance rules read images and scripts from dist", () => {
  const dist = fixture({
    pages: healthyPages('<h1>Hello</h1><img src="/hero.png" width="10" height="10" loading="lazy" alt=""><img src="/b.png" width="1" height="1" alt=""><img src="/c.png" width="1" height="1" alt="">', { enHead: '<script src="/_next/static/big.js" async></script>' }),
  });
  writeFileSync(path.join(dist, "hero.png"), randomBytes(500 * 1024));
  mkdirSync(path.join(dist, "_next/static"), { recursive: true });
  writeFileSync(path.join(dist, "_next/static/big.js"), randomBytes(300 * 1024));
  const found = ids(checkArtifact(dist, ctx));
  for (const id of ["perf.img.lazy_above_fold", "perf.img.oversized", "perf.img.lazy_missing", "perf.js.first_load_budget"]) assert.ok(found.has(id), id);
  assert.equal(found.has("perf.img.priority_missing"), false);

  const eager = fixture({ pages: healthyPages('<h1>Hello</h1><img src="/hero.png" width="10" height="10" fetchpriority="high" alt="">') });
  writeFileSync(path.join(eager, "hero.png"), randomBytes(1024));
  const clean = ids(checkArtifact(eager, ctx));
  for (const id of ["perf.img.lazy_above_fold", "perf.img.priority_missing", "perf.img.oversized", "perf.js.first_load_budget"]) assert.equal(clean.has(id), false, id);
  assert.ok(ids(checkArtifact(fixture({ pages: healthyPages('<h1>Hello</h1><img src="/x.png" width="1" height="1" alt="">') }), ctx)).has("perf.img.priority_missing"));
});

test("semantic hints: skip link, unnamed sections and repeated blocks", () => {
  const weak = ids(
    checkArtifact(fixture({ pages: healthyPages('<h1>Hello</h1><section><p>hi</p></section><div><div class="card">a</div><div class="card">b</div><div class="card">c</div></div>') }), ctx),
  );
  for (const id of ["semantic.skip_link.missing", "semantic.section.no_heading", "semantic.list.repeated_blocks"]) assert.ok(weak.has(id), id);

  const strong = ids(
    checkArtifact(
      fixture({ pages: healthyPages('<a href="#c">Skip</a><h1 id="c">Hello</h1><section aria-label="Offers"><ul><li class="card">a</li><li class="card">b</li><li class="card">c</li></ul></section>', { zhBody: '<a href="#c">跳到正文</a><h1 id="c">你好</h1>' }) }),
      ctx,
    ),
  );
  for (const id of ["semantic.skip_link.missing", "semantic.section.no_heading", "semantic.list.repeated_blocks"]) assert.equal(strong.has(id), false, id);
});

test("every catalogue rule is emitted by exactly one check or the browser checks", () => {
  const owners = new Map();
  for (const check of CHECKS) {
    for (const rule of check.rules) owners.set(rule, [...(owners.get(rule) || []), check.name]);
  }
  for (const rule of BROWSER_RULES) owners.set(rule, [...(owners.get(rule) || []), "browser"]);
  for (const rule of RUNTIME_RULES) owners.set(rule, [...(owners.get(rule) || []), "runtime"]);
  for (const rule of Object.keys(RULES)) assert.deepEqual(owners.get(rule)?.length, 1, `${rule}: ${owners.get(rule)}`);
  for (const rule of owners.keys()) assert.ok(RULES[rule], `${rule} is declared by a check but missing from the catalogue`);
});

test("pages that skip buildPageMetadata are reported as unregistered", () => {
  const dist = fixture({
    pages: {
      "en/index.html": page({ path: "/en/", title: "Studio home page", description: longDescription, body: "<h1>Hello</h1>" }),
      "zh-CN/index.html": page({ lang: "zh-CN", path: "/zh-CN/", title: "工作室首页标题", description: "这是一段足够长的中文描述，用于搜索结果摘要展示给用户阅读。", body: "<h1>你好</h1>", routeId: null }),
    },
  });
  const report = checkArtifact(dist, ctx);
  const unregistered = report.issues.filter((item) => item.rule_id === "route.unregistered").map((item) => item.page);
  assert.deepEqual(unregistered, ["/zh-CN/"]);
  assert.equal(report.pages.find((item) => item.path === "/en/").route_id, "home");
});

test("builds without any route marker (older templates) are not judged for registration", () => {
  const dist = fixture({
    pages: {
      "en/index.html": page({ path: "/en/", title: "Studio home page", description: longDescription, body: "<h1>Hello</h1>", routeId: null }),
      "zh-CN/index.html": page({ lang: "zh-CN", path: "/zh-CN/", title: "工作室首页标题", description: "这是一段足够长的中文描述，用于搜索结果摘要展示给用户阅读。", body: "<h1>你好</h1>", routeId: null }),
    },
  });
  const report = checkArtifact(dist, ctx);
  assert.deepEqual(report.issues.filter((item) => item.rule_id === "route.unregistered"), []);
});

test("noindex pages must not have a public Markdown twin", () => {
  const restricted = page({ path: "/en/account/", title: "Account settings", description: longDescription, robots: "noindex, follow", body: "<h1>Account</h1>", routeId: "account" });
  const withTwin = fixture({
    pages: {
      "en/index.html": page({ path: "/en/", title: "Studio home page", description: longDescription, body: "<h1>Hello</h1>" }),
      "en/account/index.html": restricted,
    },
  });
  const leaking = checkArtifact(withTwin, ctx).issues.filter((item) => item.rule_id.startsWith("ai.markdown"));
  assert.deepEqual(leaking.map((item) => [item.rule_id, item.page]), [["ai.markdown.noindex_twin", "/en/account/"]]);

  const withoutTwin = fixture({ pages: { "en/index.html": page({ path: "/en/", title: "Studio home page", description: longDescription, body: "<h1>Hello</h1>" }) } });
  writeFileSync(path.join(withoutTwin, "en", "account.html"), restricted);
  const clean = checkArtifact(withoutTwin, ctx).issues.filter((item) => item.rule_id.startsWith("ai.markdown"));
  assert.deepEqual(clean, []);

  const layered = fixture({ pages: {
    "en/account/index.html": page({ path: "/en/account/", title: "My account", description: longDescription, body: "<h1>Account</h1>",
      robots: "index, follow", extraHead: '<meta NAME="ROBOTS" CONTENT="none"/>' }),
  } });
  assert(checkArtifact(layered, ctx).issues.some(issue => issue.rule_id === "ai.markdown.noindex_twin"));

  const preview = checkArtifact(withTwin, { ...ctx, environment: "preview", indexable: false }).issues.filter((item) => item.rule_id.startsWith("ai.markdown"));
  assert.deepEqual(preview, [], "preview builds are noindex as a whole and keep every twin");
});

test("a private build and a mixed preview detect Markdown published outside their SEO policy", () => {
  const dist = fixture({ pages: {
    "en/index.html": page({ path: "/en/", title: "Public homepage", description: longDescription, body: "<h1>Public</h1>" }),
    "en/account/index.html": page({ path: "/en/account/", title: "My account", description: longDescription, body: "<h1>Account</h1>", robots: "noindex, follow" }),
  } });
  const leaks = (context) => checkArtifact(dist, context).issues
    .filter(issue => issue.rule_id === "ai.markdown.noindex_twin").map(issue => issue.page).sort();
  const privatePolicy = { visibility: "private", seo: false, routes: [] };
  assert.deepEqual(leaks({ ...ctx, indexable: false, renderPolicy: privatePolicy }), ["/en/", "/en/account/"]);
  const mixedPolicy = { visibility: "mixed", seo: true, routes: [
    { path: "/en/", access: "public", seo: true },
    { path: "/en/account/", access: "authenticated", seo: false },
  ] };
  assert.deepEqual(leaks({ ...ctx, environment: "preview", indexable: false, renderPolicy: mixedPolicy }), ["/en/account/"]);
});

test("structured data is checked for syntax, visible content and eligibility separately", () => {
  const ld = (data) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
  const extraHead =
    ld({ "@context": "https://schema.org", "@type": "Article", headline: "Hello world from the studio" }) +
    ld({ "@context": "https://schema.org", "@type": "Product", name: "Invisible gadget" }) +
    ld({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: `${origin}/en/` }] });
  const dist = fixture({
    pages: { "en/index.html": page({ path: "/en/", title: "Studio home page", description: longDescription, body: "<h1>Hello world from the studio</h1>", extraHead }) },
  });
  const issues = checkArtifact(dist, ctx).issues.filter((item) => item.rule_id.startsWith("structured_data"));
  assert.deepEqual(
    issues.map((item) => [item.rule_id, item.level, item.evidence]),
    [
      ["structured_data.content_mismatch", "warning", "Product: Invisible gadget"],
      ["structured_data.eligibility", "info", "Product.offers|review|aggregateRating"],
      ["structured_data.eligibility", "info", "BreadcrumbList.itemListElement>=2"],
    ],
  );
});

test("a missing 404 page is a blocker", () => {
  assert.equal(RULES["site.not_found.missing"][0], "blocker");
});

test("raw translation keys in title, description or h1 are an error", () => {
  const leaked = checkArtifact(
    fixture({
      pages: {
        "en/index.html": page({ path: "/en/", title: "seo.home.title | Morning Crumb", description: "seo.home.description", body: "<h1>home.hero.title</h1>" }),
        "zh-CN/index.html": page({ lang: "zh-CN", path: "/zh-CN/", title: "工作室首页标题", description: "这是一段足够长的中文描述，用于搜索结果摘要展示给用户阅读。", body: "<h1>你好</h1>" }),
      },
    }),
    ctx,
  );
  const issue = leaked.issues.find((item) => item.rule_id === "content.untranslated_key");
  assert.ok(issue);
  assert.equal(issue.level, "error");
  assert.equal(issue.page, "/en/");
  assert.match(issue.evidence, /title: seo\.home\.title/);
  assert.match(issue.evidence, /description: seo\.home\.description/);
  assert.match(issue.evidence, /h1: home\.hero\.title/);
  assert.equal(leaked.score.total, null);

  for (const text of ["Morning Crumb", "example.com", "www.morningcrumb.co", "studio.design", "morningcrumb.bakery", "www.morningcrumb.bakery", "Version 2.0", "v1.2"]) assert.equal(looksLikeTranslationKey(text), false, text);
  assert.equal(looksLikeTranslationKey("nav.about"), true);
});

test("raw translation keys in social metadata are found even when the visible head is valid", () => {
  for (const [attribute, field] of [["property", "og:title"], ["property", "og:description"], ["name", "twitter:title"], ["name", "twitter:description"]]) {
    const key = field.endsWith("title") ? "seo.home.title | Morning Crumb" : "seo.home.description";
    const healthy = page({ path: "/en/", title: "Morning Crumb Bakery", description: longDescription, body: "<h1>Slow bread for the neighborhood</h1>" });
    const tag = `<meta ${attribute}="${field}" content="${key}"/>`;
    const html = healthy.includes(`meta ${attribute}="${field}"`)
      ? healthy.replace(new RegExp(`<meta ${attribute}="${field}"[^>]*>`), tag)
      : healthy.replace("</head>", `${tag}</head>`);
    const report = checkArtifact(fixture({ pages: { "en/index.html": html } }), ctx);
    const issue = report.issues.find((item) => item.rule_id === "content.untranslated_key");
    assert.ok(issue, field);
    assert.ok(issue.evidence.includes(`${field}: seo.home.`), issue.evidence);
    assert.equal(report.score.total, null);
  }
});

test("the report records the commit the platform built from", () => {
  const dist = fixture({ pages: { "en/index.html": page({ path: "/en/", title: "Studio home page", description: longDescription, body: "<h1>Hello</h1>" }) } });
  assert.deepEqual(checkArtifact(dist, { ...ctx, sourceCommit: "abc1234" }).source, { commit: "abc1234" });
  assert.deepEqual(checkArtifact(dist, ctx).source, { commit: null });
});

test("hreflang completeness follows public locale policy", async () => {
  const { hreflangCheck } = await import("../lib/seo/checks/metadata.mjs");
  const issues = [];
  const ctx = { languages: ["en", "zh-CN"], renderPolicy: { seo: true, visibility: "mixed", routes: [{ path: "/en/about/", access: "public", seo: true }, { path: "/zh-CN/about/", access: "authenticated", seo: false }] } };
  hreflangCheck.page({ path: "/en/about/", head: { alternates: { en: origin + "/en/about/" } }, shouldIndex: true }, ctx, {}, (...args) => issues.push(args));
  assert.deepEqual(issues, []);
  ctx.renderPolicy.routes[1] = { path: "/zh-CN/about/", access: "public", seo: true };
  hreflangCheck.page({ path: "/en/about/", head: { alternates: { en: origin + "/en/about/" } }, shouldIndex: true }, ctx, {}, (...args) => issues.push(args));
  assert.equal(issues[0][0], "meta.hreflang.incomplete");
});

test("hreflang completeness excludes a locale disabled by its route override", async () => {
  const { hreflangCheck } = await import("../lib/seo/checks/metadata.mjs");
  const issues = [];
  hreflangCheck.page({ path: "/en/about/", head: { routeId: "about", alternates: { en: origin + "/en/about/" } }, shouldIndex: true }, { languages: ["en", "zh-CN"], seo: { route_overrides: { about: { "zh-CN": { indexing: "noindex" } } } } }, {}, (...args) => issues.push(args));
  assert.deepEqual(issues, []);
});

const SITE_IDENTITY_RULES = ["site.name.content", "site.name.length", "site.description.content", "site.description.length", "site.description.missing_name"];
const identityIssues = (site, languages = ["en", "zh-CN"]) => {
  const report = checkArtifact(fixture({ pages: { "en/index.html": page({ path: "/en/", title: "Studio home page", description: longDescription, body: "<h1>Hello</h1>" }) } }), { ...ctx, languages, seo: site === undefined ? undefined : { site } });
  return report.issues.filter((item) => SITE_IDENTITY_RULES.includes(item.rule_id));
};

test("a real site name and default description pass the site identity checks", () => {
  assert.deepEqual(identityIssues({
    name: "Acme Studio",
    description: "Acme Studio builds focused marketing sites for small product teams.",
    locales: { "zh-CN": { name: "Acme 工作室", description: "Acme 工作室为小型产品团队打造专注的营销网站，帮助他们更快上线并获得客户。" } },
  }), []);
  assert.deepEqual(identityIssues({ name: "Copywriter Hub", description: "Copywriter Hub connects teams with vetted freelance copywriters in one place." }, ["en"]), []);
  assert.deepEqual(identityIssues(undefined), [], "contexts without seo.config.json stay unaffected");
});

test("site identity flags empty, placeholder, copied and badly sized values as non-blocking guidance", () => {
  const ids = (site, languages) => identityIssues(site, languages).map((item) => item.rule_id).sort();
  assert.deepEqual(ids({ name: "A", description: "We build sites." }, ["en"]), ["site.description.length", "site.description.missing_name", "site.name.length"]);
  assert.deepEqual(ids({ name: "Acme Studio Copy", description: "Acme Studio Copy builds focused marketing sites for small product teams." }, ["en"]), ["site.name.content"]);
  assert.deepEqual(ids({ name: "", description: "" }, ["en"]), ["site.description.content", "site.name.content"]);
  // A localized override is judged on its own; an inherited value is reported once for every locale using it.
  const issues = identityIssues({ name: "Acme Studio", description: "Short.", locales: { "zh-CN": { name: "副本" } } });
  assert.deepEqual(issues.map((item) => [item.rule_id, item.evidence]).sort(), [
    ["site.description.length", "en, zh-CN: Short."],
    ["site.description.missing_name", "en: Short."],
    ["site.name.content", "zh-CN: 副本"],
  ]);
  for (const id of SITE_IDENTITY_RULES) assert.ok(["warning", "info"].includes(RULES[id][0]), `${id} must not fail a build`);
});

test("the template's own seo.config.json is reported as placeholders to replace, never as errors", () => {
  const site = JSON.parse(readFileSync(new URL("../../seo.config.json", import.meta.url), "utf8")).site;
  const manifest = JSON.parse(readFileSync(new URL("../../i18n.config.json", import.meta.url), "utf8"));
  const issues = identityIssues(site, manifest.languages.map(({ code }) => code));
  assert.deepEqual(issues.map((item) => [item.rule_id, item.level, item.evidence]).sort(), [
    ["site.description.content", "warning", "en: Make any App yours with ease."],
    ["site.name.content", "warning", "en: Your App Name"],
  ]);
});
