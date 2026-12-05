import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { checkMetadataTranslations } from "../metadata-check.mjs";

const templateRoot = fileURLToPath(new URL("../../", import.meta.url));

function exportedSite(t, html) {
  const root = mkdtempSync(path.join(tmpdir(), "enter-metadata-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "out", "en"), { recursive: true });
  writeFileSync(path.join(root, "out", "en", "index.html"), html);
  writeFileSync(path.join(root, "out", "index.html"), "<html><head><title>Morning Crumb</title></head><body><h1>Choose a language</h1></body></html>");
  writeFileSync(path.join(root, "seo.config.json"), JSON.stringify({ site: { name: "Morning Crumb", description: "A neighborhood bakery." }, indexing: "index" }));
  writeFileSync(path.join(root, "i18n.config.json"), JSON.stringify({ fallbackLng: "en", languages: [{ code: "en" }] }));
  return root;
}

function runPostbuild(root, environment) {
  return spawnSync(process.execPath, [path.join(templateRoot, "enter/postbuild.mjs"), "--quiet"], {
    cwd: root,
    env: { ...process.env, ENTER_SITE_ENV: environment, ENTER_SITE_ORIGIN: "https://bakery.example" },
    encoding: "utf8",
  });
}

const healthy = '<html lang="en"><head><title>Slow bread for the neighborhood | Morning Crumb</title><meta name="description" content="Long-fermented loaves and warm pastry at the neighborhood bakery on Ash and 4th."/><meta property="og:title" content="Slow bread for the neighborhood"/><meta property="og:description" content="A neighborhood bakery."/><meta name="twitter:title" content="Slow bread for the neighborhood"/></head><body><main><h1>Slow bread for the neighborhood</h1></main></body></html>';

for (const environment of ["preview", "production"]) {
  test(`${environment} postbuild fails on raw translation keys and keeps an actionable report`, (t) => {
    const broken = healthy.replaceAll("Slow bread for the neighborhood", "seo.home.title").replace("Long-fermented loaves and warm pastry at the neighborhood bakery on Ash and 4th.", "seo.home.description");
    const root = exportedSite(t, broken);
    const result = runPostbuild(root, environment);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /content.untranslated_key/);
    assert.match(result.stderr, /seo.home.title/);
    assert.match(result.stderr, /public\/locales\/<lang>.json/);
    const report = JSON.parse(readFileSync(path.join(root, "reports/seo/report.json"), "utf8"));
    assert.ok(report.issues.some((issue) => issue.rule_id === "content.untranslated_key"));
  });

  test(`${environment} postbuild succeeds after real page metadata is present`, (t) => {
    const root = exportedSite(t, healthy);
    const result = runPostbuild(root, environment);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(checkMetadataTranslations(path.join(root, "dist")), []);
  });
}

test("the standalone gate checks legacy artifacts without running their postbuild", (t) => {
  const root = exportedSite(t, healthy.replace('content="Slow bread for the neighborhood"', 'content="seo.home.title"'));
  const result = spawnSync(process.execPath, [path.join(templateRoot, "enter/metadata-check.mjs"), `--dist=${path.join(root, "out")}`], { encoding: "utf8" });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /en\/index.html:1:1: error \[content.untranslated_key\]/);
  assert.match(result.stderr, /og:title: seo.home.title/);
  assert.equal(checkMetadataTranslations(path.join(root, "out")).length, 1);
});

test("the platform gate really executes through a symlinked checker directory with spaces", (t) => {
  const root = exportedSite(t, healthy.replaceAll("Slow bread for the neighborhood", "seo.home.title"));
  const link = path.join(root, "shared node_modules");
  symlinkSync(path.join(templateRoot, "enter"), link, "dir");
  const result = spawnSync(process.execPath, [path.join(link, "metadata-check.mjs"), `--dist=${path.join(root, "out")}`], { encoding: "utf8" });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /content.untranslated_key/);
});

test("missing artifact data is a check execution failure, not a code diagnostic", (t) => {
  const root = exportedSite(t, healthy);
  const result = spawnSync(process.execPath, [path.join(templateRoot, "enter/metadata-check.mjs"), `--dist=${path.join(root, "missing")}`], { encoding: "utf8" });
  assert.equal(result.status, 125);
  assert.match(result.stderr, /could not run/);
});
