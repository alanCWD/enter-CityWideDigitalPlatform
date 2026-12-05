import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { parseHTML } from "linkedom";
import { selectBrowserPaths } from "../browser-check.mjs";
import { postbuild, restrictPageIndexing } from "../postbuild.mjs";
import { checkArtifact } from "../lib/seo-rules.mjs";
import { loadSiteContext } from "../lib/site-context.mjs";

test("export restrictions preserve authored crawler directives and modify only robots tags", () => {
  const prefix = `<!doctype html><html><head data-label=">"><script>let text = '<meta name="robots" content="index">';</script><!-- <meta name=robots content=all> -->`;
  const suffix = `<meta name="googlebot" content="noarchive"></head><body><script>self.__next_f.push([1,"raw & markup"])</script></body></html>`;
  const input = prefix + '<meta data-owner="site" NAME="Robots" CONTENT="INDEX, nofollow, max-snippet:12"/><meta name=robots content="all, noarchive">' + suffix;
  const output = restrictPageIndexing(input);
  assert.ok(output.startsWith(prefix) && output.endsWith(suffix));
  const { document } = parseHTML(output);
  const tags = [...document.head.querySelectorAll("meta")];
  assert.equal(tags.length, 3);
  assert.equal(tags[0].getAttribute("data-owner"), "site");
  assert.equal(tags[0].getAttribute("CONTENT"), "noindex, nofollow, max-snippet:12");
  assert.equal(tags[1].getAttribute("content"), "noindex, noarchive");
  assert.equal(restrictPageIndexing(output), output);
  assert.equal(restrictPageIndexing(prefix + suffix), prefix.replace('<script>', '<meta name="robots" content="noindex,follow"/><script>') + suffix);
  assert.equal(restrictPageIndexing(prefix + '<meta name="robots" content="none">' + suffix), prefix + '<meta name="robots" content="none">' + suffix);
});

test("plain postbuild keeps a legacy SPA shell distinct from a formal Next export", t => {
  const root = mkdtempSync(path.join(tmpdir(), "enter-legacy-spa-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(path.join(root, "i18n.config.json"), JSON.stringify({ languages: [{ code: "en" }], fallbackLng: "en" }));
  writeFileSync(path.join(root, "seo.config.json"), JSON.stringify({ site: { name: "Legacy" } }));
  mkdirSync(path.join(root, "out"));
  writeFileSync(path.join(root, "out/index.html"), '<html><head><title>Legacy</title></head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>');
  const { artifact } = postbuild(root);
  assert.equal(artifact.kind, "static");
  assert.equal(artifact.adapter, undefined);
  assert.equal(JSON.parse(readFileSync(path.join(root, "enter.artifact.json"), "utf8")).adapter, undefined);
});

test("a registered root is checked as a content page; the language selector keeps its entry semantics", t => {
  const root = mkdtempSync(path.join(tmpdir(), "enter-root-markdown-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(path.join(root, "i18n.config.json"), JSON.stringify({ languages: [{ code: "en" }], fallbackLng: "en" }));
  writeFileSync(path.join(root, "seo.config.json"), JSON.stringify({ site: { name: "Studio", origin: "https://studio.example" }, indexing: "index" }));
  const dist = path.join(root, "dist");
  const marker = '<meta name="enter-route" content="home"><link rel="alternate" type="text/markdown" href="/index.md">';
  const html = (metadata) => `<html lang="en"><head><title>Studio</title>${metadata}</head><body><main><h1>Studio homepage</h1></main></body></html>`;
  const build = metadata => {
    mkdirSync(path.join(root, "out"));
    writeFileSync(path.join(root, "out/index.html"), html(metadata));
    writeFileSync(path.join(root, "out/sitemap.xml"), "<urlset></urlset>");
    return postbuild(root);
  };

  const registered = build(marker);
  assert.match(readFileSync(path.join(dist, "index.md"), "utf8"), /# Studio homepage/);
  assert.equal(registered.report.checks.find(check => check.name === "markdown" && check.page === "/").status, "passed");
  assert.deepEqual(selectBrowserPaths(dist), ["/"]);
  assert.deepEqual(selectBrowserPaths(dist, ["/"]), ["/"]);
  const production = { ...registered.ctx, environment: "production", indexable: true };
  const issues = checkArtifact(dist, production).issues;
  assert(issues.some(issue => issue.rule_id === "site.sitemap.page_missing" && issue.page === "/"));
  assert(issues.some(issue => issue.rule_id === "meta.og.incomplete" && issue.page === "/"));
  assert.equal(registered.report.checks.find(check => check.name === "content" && check.page === "/").status, "passed");
  rmSync(path.join(dist, "index.md"));
  assert(checkArtifact(dist, registered.ctx).issues.some(issue => issue.rule_id === "ai.markdown.missing" && issue.page === "/"));

  const selector = build("");
  assert.equal(existsSync(path.join(dist, "index.md")), false);
  assert.deepEqual(selectBrowserPaths(dist), []);
  assert.deepEqual(selectBrowserPaths(dist, ["/", "/en/"]), ["/en/"]);
  assert(!checkArtifact(dist, production).issues.some(issue => issue.rule_id === "site.sitemap.page_missing"));
  assert.equal(selector.report.checks.find(check => check.name === "open-graph" && check.page === "/").reason, "language_entry_page");
  assert.equal(selector.report.checks.find(check => check.name === "markdown" && check.page === "/").reason, "language_entry_page");
});

function withEnv(t, values) {
  const previous = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
  const restore = () => { for (const [key, value] of Object.entries(previous)) if (value === undefined) delete process.env[key]; else process.env[key] = value; };
  t.after(restore);
  for (const [key, value] of Object.entries(values)) if (value === undefined) delete process.env[key]; else process.env[key] = value;
}

const exportedPage = ({ lang = "en", route, title, pathname, extra = "" }) => `<html lang="${lang}"><head><title>${title}</title><meta name="description" content="${title} description"><meta name="enter-route" content="${route}"><link rel="canonical" href="https://studio.example${pathname}">${extra}</head><body><main><h1>${title}</h1><p>Body.</p></main></body></html>`;

function productionSite(t, { seo = {} } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), "enter-postbuild-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(path.join(root, "i18n.config.json"), JSON.stringify({ languages: [{ code: "en" }], fallbackLng: "en" }));
  writeFileSync(path.join(root, "seo.config.json"), JSON.stringify({ site: { name: "Studio", description: "Studio site" }, indexing: "index", ...seo }));
  const write = (directory, pages) => {
    for (const [file, html] of Object.entries({ "index.html": "<html><head><title>Studio</title></head><body></body></html>", ...pages })) {
      mkdirSync(path.dirname(path.join(root, directory, file)), { recursive: true });
      writeFileSync(path.join(root, directory, file), html);
    }
  };
  return { root, dist: path.join(root, "dist"), write };
}

test("postbuild and the checks read the .env files the Next build loaded; the real environment wins", t => {
  withEnv(t, { ENTER_SITE_ENV: "production", ENTER_SITE_ORIGIN: undefined, CLOUDFLARE_PROJECT_NAME: undefined, ENTER_SEO_VERIFY: undefined, NODE_ENV: undefined });
  const { root, dist, write } = productionSite(t);
  writeFileSync(path.join(root, ".env"), "ENTER_SITE_ORIGIN=https://base.example\nENTER_ONLY_IN_FILE=1\n");
  writeFileSync(path.join(root, ".env.production"), "ENTER_SITE_ORIGIN=https://production.example\n");
  writeFileSync(path.join(root, ".env.local"), "ENTER_SITE_ORIGIN=https://studio.example\n");
  write("out", { "en/index.html": exportedPage({ route: "home", title: "Studio home", pathname: "/en/" }) });

  const { ctx } = postbuild(root);
  assert.equal(ctx.origin, "https://studio.example");
  assert.equal(ctx.originSource, "platform");
  assert.equal(ctx.indexable, true);
  assert.doesNotMatch(readFileSync(path.join(dist, "_headers"), "utf8"), /\/\*\n {2}Content-Signal: [^\n]*\n {2}X-Robots-Tag: noindex/);
  assert.equal(JSON.parse(readFileSync(path.join(root, "reports/seo/build-context.json"), "utf8")).origin, "https://studio.example");
  assert.equal(loadSiteContext({ root }).origin, "https://studio.example");
  assert.equal(process.env.ENTER_SITE_ORIGIN, undefined);
  assert.equal(process.env.ENTER_ONLY_IN_FILE, undefined);
  assert.equal(process.env.__NEXT_PROCESSED_ENV, undefined);

  rmSync(path.join(root, ".env.local"));
  assert.equal(loadSiteContext({ root }).origin, "https://production.example");
  process.env.ENTER_SITE_ORIGIN = "https://real.example";
  assert.equal(loadSiteContext({ root }).origin, "https://real.example");
  assert.equal(loadSiteContext({ root, env: { ENTER_SITE_ENV: "production" } }).origin, null);
});

test("a head-snippet noindex is decided before Markdown twins, llms.txt and headers are written", t => {
  withEnv(t, { ENTER_SITE_ENV: "production", ENTER_SITE_ORIGIN: undefined, NODE_ENV: undefined });
  const { root, dist, write } = productionSite(t, { seo: { site: { name: "Studio", description: "Studio site", origin: "https://studio.example" }, ai: { llms_txt: true } } });
  const pages = { "en/index.html": exportedPage({ route: "home", title: "Studio home", pathname: "/en/" }), "en/about/index.html": exportedPage({ route: "about", title: "About Studio", pathname: "/en/about/" }) };
  write("out", pages);
  const indexed = postbuild(root);
  assert.equal(indexed.markdownCount, 2);
  assert.match(readFileSync(path.join(dist, "llms.txt"), "utf8"), /\/en\/about\/index\.md/);
  assert.match(readFileSync(path.join(dist, "_headers"), "utf8"), /\/en\/about\/index\.md\n {2}Link: /);

  write("out", pages);
  write("enter", { "head-snippets.html": '<meta name="robots" content="noindex">' });
  const restricted = postbuild(root);
  assert.match(readFileSync(path.join(dist, "en/about/index.html"), "utf8"), /<meta name="robots" content="noindex">\n<\/head>/);
  assert.equal(restricted.markdownCount, 0);
  assert.equal(existsSync(path.join(dist, "en/index.md")), false);
  assert.equal(existsSync(path.join(dist, "en/about/index.md")), false);
  assert.doesNotMatch(readFileSync(path.join(dist, "llms.txt"), "utf8"), /index\.md/);
  assert.doesNotMatch(readFileSync(path.join(dist, "_headers"), "utf8"), /index\.md\n/);
});

test("a postbuild re-run removes the Markdown twin of a page that became noindex", t => {
  withEnv(t, { ENTER_SITE_ENV: "production", ENTER_SITE_ORIGIN: undefined, NODE_ENV: undefined });
  const { root, dist, write } = productionSite(t, { seo: { site: { name: "Studio", description: "Studio site", origin: "https://studio.example" }, ai: { llms_txt: true } } });
  const about = extra => ({ "en/about/index.html": exportedPage({ route: "about", title: "About Studio", pathname: "/en/about/", extra }) });
  write("out", { "en/index.html": exportedPage({ route: "home", title: "Studio home", pathname: "/en/" }), ...about("") });
  assert.equal(postbuild(root).markdownCount, 2);
  assert.equal(existsSync(path.join(dist, "en/about/index.md")), true);

  write("dist", about('<meta name="robots" content="noindex">'));
  assert.equal(postbuild(root).markdownCount, 1);
  assert.equal(existsSync(path.join(dist, "en/about/index.md")), false);
  assert.equal(existsSync(path.join(dist, "en/index.md")), true);
  assert.doesNotMatch(readFileSync(path.join(dist, "llms.txt"), "utf8"), /about/);
  assert.doesNotMatch(readFileSync(path.join(dist, "_headers"), "utf8"), /about/);
});

test("the artifact descriptor is never written through a planted symlink", t => {
  const outside = mkdtempSync(path.join(tmpdir(), "enter-outside-"));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  for (const target of ["existing.json", "dangling.json"]) {
    const { root, write } = productionSite(t);
    const victim = path.join(outside, target);
    if (target === "existing.json") writeFileSync(victim, "outside project\n");
    symlinkSync(victim, path.join(root, "enter.artifact.json"));
    write("out", {});
    const { artifact } = postbuild(root);
    assert.equal(target === "existing.json" ? readFileSync(victim, "utf8") : existsSync(victim), target === "existing.json" ? "outside project\n" : false);
    assert.equal(lstatSync(path.join(root, "enter.artifact.json")).isFile(), true);
    assert.deepEqual(JSON.parse(readFileSync(path.join(root, "enter.artifact.json"), "utf8")), artifact);
  }
});
