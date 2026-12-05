import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

// What generated projects receive: no private registry, no dependency or
// configuration that only a server build or a removed experiment needed.
const root = new URL("../../", import.meta.url);
function trackedFiles() {
  try { return execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\0").filter(Boolean); }
  catch { return null; }
}
const tracked = trackedFiles() ?? [];
const skip = tracked.length ? false : "not a git checkout";

test("generated projects carry no private registry and no fixture-only dependency", () => {
  assert.equal(existsSync(new URL(".npmrc", root)), false);
  const { dependencies, devDependencies } = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
  const fixtureOnly = ["vinext", "@vinext/cloudflare", "vite", "@vitejs/plugin-react", "@vitejs/plugin-rsc", "@cloudflare/vite-plugin"];
  assert.deepEqual(fixtureOnly.filter((name) => name in dependencies || name in devDependencies), []);
  for (const name of ["open-next.config.ts", "wrangler.jsonc"]) {
    assert.equal(existsSync(new URL(name, root)), false, `${name} belongs in enter/server/`);
    assert.equal(existsSync(new URL(`enter/server/${name}`, root)), true);
  }
});

test("no tracked file links to internal GitLab merge requests", { skip }, () => {
  const offenders = tracked.filter((file) => {
    try { return /gitlab\.knoffice\.tech\/\S*merge_requests/.test(readFileSync(new URL(file, root), "utf8")); } catch { return false; }
  });
  assert.deepEqual(offenders, []);
});
