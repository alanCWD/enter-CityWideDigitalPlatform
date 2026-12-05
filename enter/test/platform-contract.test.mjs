import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { loadRenderPolicy, POLICY_LIMITS } from "../lib/render-policy.mjs";
import { readArtifact, validateArtifact } from "../lib/artifact.mjs";
import { parseStrictJson } from "../lib/strict-json.mjs";

function scratch(t) {
  const base = path.resolve(".test-runtime");
  mkdirSync(base, { recursive: true });
  const root = mkdtempSync(path.join(base, "contract-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

const policy = { schema_version: 1, deployment: "static", visibility: "public", seo: true, reason: "Public content.", routes: [{ path: "/", rendering: "ssg", seo: true, access: "public", freshness: { mode: "build" }, reason: "Build-time content." }] };

test("static descriptors accept an explicit Next export producer without upgrading legacy facts", () => {
  const legacy = { schema_version: 1, kind: "static", assets: "dist" };
  assert.equal(validateArtifact(legacy).adapter, undefined);
  assert.equal(validateArtifact({ ...legacy, adapter: "next-export" }).adapter, "next-export");
  for (const adapter of ["opennext", "vinext", "vite", "", null]) {
    assert.throws(() => validateArtifact({ ...legacy, adapter }), /static.*adapter/);
  }
});

test("file loaders reject duplicate keys and invalid UTF-8 before host admission", (t) => {
  const root = scratch(t);
  const file = path.join(root, "enter.render.json");
  for (const raw of [
    JSON.stringify(policy).replace('"seo":true', '"seo":true,"seo":true'),
    JSON.stringify(policy).replace('"mode":"build"', '"mode":"build","mode":"build"'),
    JSON.stringify(policy).replace('"schema_version":1', '"schema_version":1,"schema\\u005fversion":1'),
  ]) {
    writeFileSync(file, raw);
    assert.throws(() => loadRenderPolicy(root), /duplicate/);
  }
  writeFileSync(file, Buffer.concat([Buffer.from(JSON.stringify(policy).replace("Public content.", "__BAD_UTF8__").split("__BAD_UTF8__")[0]), Buffer.from([255]), Buffer.from(JSON.stringify(policy).split("Public content.")[1])]));
  assert.throws(() => loadRenderPolicy(root), /JSON/);
  writeFileSync(path.join(root, "enter.artifact.json"), '{"schema_version":1,"kind":"static","kind":"static","assets":"dist"}');
  assert.throws(() => readArtifact(root), /duplicate/);
});

test("strict parsing keeps escaped strings and independent nested keys intact", () => {
  const value = { reason: 'Quotes " , : [ ] { } and backslash \\ are ordinary data.', routes: [{ key: 1 }, { key: 2 }] };
  assert.deepEqual(parseStrictJson(JSON.stringify(value), "test"), value);
  assert.throws(() => parseStrictJson('{"reason":"a","reason":"private-secret"}', "test"), (error) => /duplicate/.test(error.message) && !error.message.includes("private-secret"));
});

test("artifact route count and descriptor bytes match the Go host limits", (t) => {
  const routes = Array.from({ length: 1025 }, (_, i) => ({ id: `p${i}`, path: `/p${i}/`, rendering: "ssg" }));
  const descriptor = { schema_version: 1, kind: "static", assets: "dist", routes };
  assert.throws(() => validateArtifact(descriptor), /1024/);
  validateArtifact({ ...descriptor, routes: routes.slice(0, 1024) });
  assert.throws(() => validateArtifact({ ...descriptor, routes: [{ id: "x".repeat(257), path: "/", rendering: "ssg" }] }), /bounded/);
  assert.throws(() => validateArtifact({ ...descriptor, routes: [{ id: "ssr", path: "/", rendering: "ssr" }] }), /rendering/);
  const root = scratch(t);
  writeFileSync(path.join(root, "enter.artifact.json"), " ".repeat(POLICY_LIMITS.bytes + 1));
  assert.throws(() => readArtifact(root), /1 MiB/);
});

test("descriptor paths cannot widen the host's executable or public-root grammar", () => {
  for (const assets of ["/outside", "../outside", "dist/$root", "dist/!root", "díst", "a".repeat(256), "dist/space name"]) {
    assert.throws(() => validateArtifact({ schema_version: 1, kind: "static", assets }), /platform-safe/);
  }
  const worker = { schema_version: 1, kind: "server", adapter: "opennext", runtime: "cloudflare-workers", assets: ".open-next/assets", entry: ".open-next/worker.js" };
  validateArtifact(worker);
  for (const entry of [".open-next/assets/worker.js", ".open-next/worker.txt", ".open-next/assets"]) assert.throws(() => validateArtifact({ ...worker, entry }), /separate/);
});


test("artifact and policy loaders reject symlinks and malformed UTF-8 inside JSON strings", (t) => {
  const root = scratch(t);
  const artifact = { schema_version: 1, kind: "static", assets: "dist" };
  writeFileSync(path.join(root, "outside.json"), JSON.stringify(artifact));
  symlinkSync(path.join(root, "outside.json"), path.join(root, "enter.artifact.json"));
  assert.throws(() => readArtifact(root), /regular|symlink/);
  rmSync(path.join(root, "enter.artifact.json"));
  writeFileSync(path.join(root, "enter.artifact.json"), Buffer.concat([Buffer.from('{"schema_version":1,"kind":"static","assets":"di'), Buffer.from([255]), Buffer.from('st"}')]));
  assert.throws(() => readArtifact(root), /JSON|UTF/i);
  writeFileSync(path.join(root, "outside-policy.json"), JSON.stringify(policy));
  symlinkSync(path.join(root, "outside-policy.json"), path.join(root, "enter.render.json"));
  assert.throws(() => loadRenderPolicy(root), /regular|symlink/);
});
