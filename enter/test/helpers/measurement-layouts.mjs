import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

// The template uses Next's default page extensions. Route groups and dynamic
// segments are ordinary branches; only _private folders opt out of routing.
const extensions = ["tsx", "ts", "jsx", "js"];
const hasFile = (entries, name) => extensions
  .map((extension) => `${name}.${extension}`)
  .find((file) => entries.some((entry) => entry.isFile() && entry.name === file));

export async function findApplicationRootLayouts(projectRoot) {
  const appDir = path.join(projectRoot, existsSync(path.join(projectRoot, "app")) ? "app" : "src/app");
  const roots = new Set();
  async function visit(directory, ancestorLayout) {
    const entries = await readdir(directory, { withFileTypes: true });
    const layout = hasFile(entries, "layout");
    const rootLayout = ancestorLayout || (layout && path.join(directory, layout));
    // Next's page tree is activated by page/default, not by an orphan
    // not-found boundary or other colocated source without a route.
    if (["page", "default"].some((name) => hasFile(entries, name))) {
      assert.ok(rootLayout, `Next UI route has no root layout: ${path.relative(projectRoot, directory)}`);
      roots.add(rootLayout);
    }
    for (const entry of entries) {
      if (entry.isDirectory() && !entry.name.startsWith("_")) {
        await visit(path.join(directory, entry.name), rootLayout);
      }
    }
  }
  await visit(appDir);
  assert.ok(roots.size, "No active Next application root layouts found");
  return [...roots].sort().map((file) => path.relative(projectRoot, file));
}

export async function assertMeasurementRootLayouts(projectRoot, { requireEnterAnalytics = true } = {}) {
  const roots = await findApplicationRootLayouts(projectRoot);
  let hasEnterAnalytics = false;
  for (const file of roots) {
    const layout = await readFile(path.join(projectRoot, file), "utf8");
    assert.match(layout, /<GoogleAnalyticsHead\s*\/>/, `${file} must retain GoogleAnalyticsHead`);
    assert.match(layout, /<GoogleAnalytics(?:\s|\/>)/, `${file} must retain GoogleAnalytics`);
    hasEnterAnalytics ||= /<EnterAnalytics\s*\/>/.test(layout);
  }
  // The language-entry root intentionally has no Enter Analytics. Keep the
  // application's existing content-root installation, including an unprefixed root.
  if (requireEnterAnalytics) assert.ok(hasEnterAnalytics, "Application root layouts must retain EnterAnalytics");
  return roots;
}
