import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { BUILD_GATE_RULES, RULES } from "../lib/seo/catalogue.mjs";
import { assertBuildGate, checkBuildGate } from "../lib/seo/gate.mjs";
import { checkArtifact } from "../lib/seo-rules.mjs";

const templateRoot = fileURLToPath(new URL("../../", import.meta.url));
const NEXT = '<script src="/_next/static/chunks/main.js" async=""></script>';

function page({ route = "about", intent = "index", publicRoot = false, title = "About the bakery | Morning Crumb", main = "<h1>About</h1><p>Slow bread since 2011.</p>" } = {}) {
  const markers = route ? `<meta name="enter-route" content="${route}"/><meta name="enter-indexing" content="${intent}"/>` : "";
  return `<html lang="en"${publicRoot ? ' data-enter-public-root="true"' : ""}><head><title>${title}</title><meta name="robots" content="noindex, follow"/>${markers}${NEXT}</head><body><main>${main}</main></body></html>`;
}

function dist(t, pages) {
  const root = mkdtempSync(path.join(tmpdir(), "enter-gate-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [file, html] of Object.entries(pages)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), html);
  }
  return root;
}

const ids = (issues) => issues.map((issue) => `${issue.rule_id} ${issue.page}`);

test("every gated rule is in the catalogue", () => {
  for (const rule of BUILD_GATE_RULES) assert.ok(RULES[rule], rule);
});

test("a healthy preview artifact passes although every page is noindex", (t) => {
  const root = dist(t, { "index.html": page({ route: "home" }), "about/index.html": page() });
  assert.deepEqual(checkBuildGate(root), []);
});

test("a public page that prerenders only a loading state fails", (t) => {
  const root = dist(t, {
    "index.html": page({ route: "home" }),
    "products/index.html": page({ route: "products", main: "<h1>Products</h1><p>Loading...</p>" }),
    "team/index.html": page({ route: "team", main: '<h1>Team</h1><div class="h-4 animate-pulse rounded"></div>' }),
    "blog/index.html": page({ route: "blog", main: "" }),
  });
  assert.deepEqual(ids(checkBuildGate(root)).sort(), ["content.empty /blog/", "content.loading_only /products/", "content.loading_only /team/"]);
  assert.throws(() => assertBuildGate(checkBuildGate(root)), /products\/index\.html:1:1: error \[content\.loading_only\] \/products\/: Loading\.\.\.[\s\S]*indexing: "noindex"/);
});

test("the same page is accepted once its route is kept out of search", (t) => {
  const root = dist(t, {
    "index.html": page({ route: "home" }),
    "dashboard/index.html": page({ route: "dashboard", intent: "noindex", main: "<p>Loading...</p>" }),
  });
  assert.deepEqual(checkBuildGate(root), []);
});

test("an unregistered Next page fails; copied static files and the language entry do not", (t) => {
  const root = dist(t, {
    "index.html": page({ route: null, main: "<h1>Choose a language</h1>" }),
    "en/index.html": page({ route: "home" }),
    "en/pricing/index.html": page({ route: null }),
    "google1234.html": "<html><body>google-site-verification: google1234.html</body></html>",
  });
  assert.deepEqual(ids(checkBuildGate(root)), ["route.unregistered /en/pricing/"]);
  assert.throws(() => assertBuildGate(checkBuildGate(root)), /buildPageMetadata/);
});

test("an unregistered public homepage fails even when it is the only page", (t) => {
  const root = dist(t, { "index.html": page({ route: null, publicRoot: true }) });
  assert.deepEqual(ids(checkBuildGate(root)), ["route.unregistered /"]);
  const report = checkArtifact(root, { root, environment: "preview", indexable: false, languages: ["en"], fallbackLanguage: "en", ai: {} });
  assert.deepEqual(ids(report.issues.filter(issue => issue.rule_id === "route.unregistered")), ["route.unregistered /"]);
});

test("loading headings and loading a named resource fail while an article about loading passes", (t) => {
  const root = dist(t, {
    "guides/index.html": page({ main: "<h1>Guides</h1><p>Loading guides…</p>" }),
    "feed/index.html": page({ main: "<h1>Loading…</h1>" }),
    "handbook/index.html": page({ main: "<h1>Loading guides</h1><p>Loading docks open at six.</p>" }),
    "article/index.html": page({ main: "<h1>Loading…</h1><p>This animation illustrates how cargo loads.</p>" }),
  });
  assert.deepEqual(ids(checkBuildGate(root)), ["content.loading_only /feed/", "content.loading_only /guides/"]);
});

test("SEO reports skip intentional noindex shells and still check public preview pages", (t) => {
  const root = dist(t, {
    "index.html": page({ route: "home" }),
    "members/index.html": page({ intent: "noindex", main: "<h1>Members</h1><p>Loading...</p>" }),
    "members/archive/index.html": page({ intent: "noindex", main: "" }),
    "guides/index.html": page({ intent: "index", main: "<p>Loading guides…</p>" }).replace("noindex, follow", "index, follow"),
  });
  for (const environment of ["preview", "production"]) {
    const report = checkArtifact(root, { root, environment, indexable: environment === "production", languages: ["en"], fallbackLanguage: "en", defaultLocaleAtRoot: true, ai: {} });
    assert.deepEqual(ids(report.issues.filter(issue => ["content.loading_only", "content.empty"].includes(issue.rule_id))), ["content.loading_only /guides/"]);
  }
});

test("a noindex homepage does not exempt unregistered pages on an indexable site", (t) => {
  for (const environment of ["preview", "production"]) {
    const pricing = page({ route: null });
    const root = dist(t, {
      "index.html": page({ route: "home", intent: "noindex", publicRoot: environment === "preview" }),
      "pricing/index.html": environment === "production" ? pricing.replace("noindex, follow", "index, follow") : pricing,
    });
    assert.deepEqual(ids(checkBuildGate(root)), ["route.unregistered /pricing/"]);
  }
});

test("a site that is noindex as a whole may keep unregistered pages", (t) => {
  const root = dist(t, { "index.html": page({ route: "home", intent: "noindex" }), "tool/index.html": page({ route: null }) });
  assert.deepEqual(checkBuildGate(root), []);
});

test("artifacts from templates without the indexing marker are not judged", (t) => {
  const legacy = page({ main: "<p>Loading...</p>" }).replace(/<meta name="enter-indexing"[^>]*>/, "");
  const root = dist(t, { "index.html": legacy, "extra/index.html": page({ route: null }) });
  assert.deepEqual(checkBuildGate(root), []);
});

test("a built site that kept the template's name fails; the untouched template does not", (t) => {
  const blank = '<h1>Welcome to your blank app</h1><p>Make any App yours with ease.</p>';
  const untouched = dist(t, { "index.html": page({ route: "home", title: "Your App Name", main: blank }) });
  assert.deepEqual(checkBuildGate(untouched), []);
  const copiedHTML = dist(t, { "index.html": page({ route: "home", title: "Your App Name", main: blank }), "google123.html": "<html><body>Search Console verification</body></html>" });
  assert.deepEqual(checkBuildGate(copiedHTML), []);
  const localizedStarter = dist(t, {
    "index.html": page({ route: null, main: "<h1>Choose a language</h1>" }),
    "en/index.html": page({ route: "home", title: "Your App Name", main: blank }),
  });
  assert.deepEqual(checkBuildGate(localizedStarter), []);
  const partial = dist(t, { "index.html": page({ route: "home", title: "Your App Name", main: blank }), "about/index.html": page({ title: "About | Your App Name" }) });
  assert.deepEqual(ids(checkBuildGate(partial)).sort(), ["content.template_placeholder /", "content.template_placeholder /about/"]);
  const built = dist(t, { "index.html": page({ route: "home", title: "Your App Name", main: "<h1>Morning Crumb</h1><p>Slow bread since 2011.</p>" }), "about/index.html": page({ title: "About | Your App Name" }) });
  const issues = checkBuildGate(built);
  assert.deepEqual(ids(issues).sort(), ["content.template_placeholder /", "content.template_placeholder /about/"]);
  assert.throws(() => assertBuildGate(issues), /error \[content\.template_placeholder\] \/: title: Your App Name\n[\s\S]*seo\.config\.json/);
  const hidden = dist(t, { "index.html": page({ route: "home", title: "Morning Crumb" }), "admin/index.html": page({ route: "admin", intent: "noindex", title: "Admin | Your App Name" }) });
  assert.deepEqual(checkBuildGate(hidden), []);
});

test("the platform gate exits 1 with a rule diagnostic", (t) => {
  const root = dist(t, { "index.html": page({ route: "home" }), "products/index.html": page({ route: "products", main: "<p>加载中…</p>" }) });
  const result = spawnSync(process.execPath, [path.join(templateRoot, "enter/metadata-check.mjs"), `--dist=${root}`], { encoding: "utf8" });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /products\/index\.html:1:1: error \[content\.loading_only\]/);
});

test("the report names loading-only content and leftover template copy", (t) => {
  const root = dist(t, {
    "index.html": page({ route: "home", title: "Your App Name | Your App Name", main: "<h1>Welcome to your blank app</h1><p>Loading...</p>" }),
    "about/index.html": page(),
  });
  const report = checkArtifact(root, { root, environment: "preview", indexable: false, languages: ["en"], fallbackLanguage: "en", defaultLocaleAtRoot: true, ai: {} });
  const home = report.issues.filter((issue) => issue.page === "/");
  assert.ok(home.some((issue) => issue.rule_id === "content.loading_only" && issue.level === "blocker"));
  assert.match(home.find((issue) => issue.rule_id === "content.template_placeholder").evidence, /title: Your App Name[\s\S]*h1: Welcome to your blank app/);
  assert.ok(!report.issues.some((issue) => issue.page === "/about/" && /^content\./.test(issue.rule_id)));
});
