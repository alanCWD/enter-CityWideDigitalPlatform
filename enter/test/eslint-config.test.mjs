import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { ESLint } from "eslint";

const template = fileURLToPath(new URL("../../", import.meta.url));

function fixture(t) {
  const base = path.join(template, ".test-runtime");
  mkdirSync(base, { recursive: true });
  const root = mkdtempSync(path.join(base, "eslint-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "src/app"), { recursive: true });
  copyFileSync(path.join(template, "eslint.config.js"), path.join(root, "eslint.config.mjs"));
  const put = (name, content) => {
    const filename = path.join(root, name);
    mkdirSync(path.dirname(filename), { recursive: true });
    writeFileSync(filename, content);
    return filename;
  };
  return { eslint: new ESLint({ cwd: root }), put };
}

test("lint excludes the migration archive while ordinary CommonJS remains checked", async t => {
  const { eslint, put } = fixture(t);
  const staged = put(".enter/migration/template/enter/dev/source-loader.cjs", "invalid archived source {\n");
  const legacy = put(".enter/migration/legacy/main.tsx", "invalid archived source {\n");
  const commonjs = put("local-tool.cjs", "module.exports = { ready: true };\n");
  assert.equal(await eslint.isPathIgnored(staged), true);
  assert.equal(await eslint.isPathIgnored(legacy), true);
  assert.equal(await eslint.isPathIgnored(commonjs), false);
  const [result] = await eslint.lintFiles([commonjs]);
  assert.equal(result.fatalErrorCount, 0);
  assert.equal(result.errorCount, 0);
});

test("migration lint exclusions retain actual React Hooks validation for application source", async t => {
  const { eslint, put } = fixture(t);
  const application = put("src/conditional.tsx", 'import { useState } from "react";\nexport function Sample({ enabled }: { enabled: boolean }) {\n  if (enabled) useState(0);\n  return null;\n}\n');
  assert.equal(await eslint.isPathIgnored(application), false);
  const [result] = await eslint.lintFiles([application]);
  assert(result.messages.some(message => message.ruleId === "react-hooks/rules-of-hooks" && message.severity === 2));
});
