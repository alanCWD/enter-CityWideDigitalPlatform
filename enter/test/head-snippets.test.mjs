import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { HEAD_SNIPPETS_FILE, injectHeadSnippets, readHeadSnippets } from "../lib/head-snippets.mjs";

const snippet = '<script async src="https://www.googletagmanager.com/gtag/js?id=G-TEST"></script>';

function dist(files) {
  const dir = mkdtempSync(path.join(tmpdir(), "enter-head-"));
  for (const [file, html] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), html);
  }
  return dir;
}

const read = (dir, file) => readFileSync(path.join(dir, file), "utf8");

test("places the snippet before </head> in every document except _next assets", () => {
  const dir = dist({
    "en/index.html": "<html><head><title>a</title></head><body></body></html>",
    "en/about/index.html": "<html><head><title>b</title></head><body></body></html>",
    "404.html": "<html><head ></head><body></body></html>",
    "_next/static/chunk.html": "<head></head>",
  });
  assert.equal(injectHeadSnippets(dir, snippet), 3);
  assert.ok(read(dir, "en/index.html").includes(`<title>a</title>${snippet}\n</head>`));
  assert.ok(read(dir, "en/about/index.html").includes(snippet));
  assert.ok(read(dir, "404.html").includes(snippet));
  assert.equal(read(dir, "_next/static/chunk.html"), "<head></head>");
});

test("is idempotent and skips documents without a head", () => {
  const dir = dist({ "index.html": "<html><head></head></html>", "frag.html": "<div>fragment</div>" });
  assert.equal(injectHeadSnippets(dir, snippet), 1);
  assert.equal(injectHeadSnippets(dir, snippet), 0);
  assert.equal(read(dir, "index.html").split(snippet).length, 2);
  assert.equal(read(dir, "frag.html"), "<div>fragment</div>");
});

test("an absent or empty snippet file changes nothing", () => {
  const root = dist({});
  assert.equal(readHeadSnippets(root), "");
  mkdirSync(path.join(root, "enter"));
  writeFileSync(path.join(root, HEAD_SNIPPETS_FILE), "  \n");
  assert.equal(readHeadSnippets(root), "");
  const out = dist({ "index.html": "<head></head>" });
  assert.equal(injectHeadSnippets(out, ""), 0);
  assert.equal(read(out, "index.html"), "<head></head>");
});

test("reads and trims the snippet file the platform writes", () => {
  const root = dist({ [HEAD_SNIPPETS_FILE]: `\n${snippet}\n` });
  assert.equal(readHeadSnippets(root), snippet);
});
