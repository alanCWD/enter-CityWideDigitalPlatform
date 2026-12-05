import assert from "node:assert/strict";
import test from "node:test";

import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants.js";

import { withEnter } from "../next.mjs";
import { switchLanguagePath } from "../../src/i18n/language-links.ts";
import { localizedPath, markdownUrlPath } from "../../src/seo/resolve.ts";

async function resolve(phase, { cwd, env = {}, project = {} } = {}) {
  const prevCwd = process.cwd;
  const prevEnv = { ...process.env };
  if (cwd) process.cwd = () => cwd;
  for (const [key, value] of Object.entries(env)) process.env[key] = value;
  try {
    return await withEnter(project)(phase, {});
  } finally {
    process.cwd = prevCwd;
    for (const key of Object.keys(env)) {
      if (key in prevEnv) process.env[key] = prevEnv[key];
      else delete process.env[key];
    }
  }
}

test("global-not-found is enabled without clobbering project experimental options", async () => {
  const plain = await resolve(PHASE_PRODUCTION_BUILD, { cwd: "/home/dev/site" });
  assert.equal(plain.experimental.globalNotFound, true);

  const project = await resolve(PHASE_PRODUCTION_BUILD, { cwd: "/home/dev/site", project: { experimental: { typedEnv: true, staleTimes: { dynamic: 30 } } } });
  assert.deepEqual(project.experimental, { typedEnv: true, staleTimes: { dynamic: 30 }, globalNotFound: true, agentUpgrade: false });

  const viaFunction = await resolve(PHASE_DEVELOPMENT_SERVER, { cwd: "/home/dev/site", project: async () => ({ experimental: { typedEnv: true } }) });
  assert.deepEqual(viaFunction.experimental, { typedEnv: true, globalNotFound: true, agentUpgrade: false });
});

test("the agent upgrade nudge is off so an advisory cannot fail agent-run builds", async () => {
  const plain = await resolve(PHASE_PRODUCTION_BUILD, { cwd: "/home/dev/site" });
  assert.equal(plain.experimental.agentUpgrade, false);
  // The project cannot turn the nudge back on through its own experimental block.
  const project = await resolve(PHASE_PRODUCTION_BUILD, { cwd: "/home/dev/site", project: { experimental: { agentUpgrade: "security" } } });
  assert.equal(project.experimental.agentUpgrade, false);
  // The option must exist in the installed Next's config schema.
  const { createRequire } = await import("node:module");
  const require = createRequire(import.meta.url);
  const { configSchema } = require("next/dist/server/config-schema.js");
  assert.equal(configSchema.safeParse(plain).success, true);
});

test("sandbox builds root Turbopack at /workspace so a symlinked node_modules resolves", async () => {
  const config = await resolve(PHASE_PRODUCTION_BUILD, { cwd: "/workspace/build-abc123" });
  assert.equal(config.turbopack.root, "/workspace");
});

test("sandbox dev server roots Turbopack at /workspace as well", async () => {
  const config = await resolve(PHASE_DEVELOPMENT_SERVER, { cwd: "/workspace/thread" });
  assert.equal(config.turbopack.root, "/workspace");
});

test("production builds outside the sandbox keep Turbopack's default root", async () => {
  const config = await resolve(PHASE_PRODUCTION_BUILD, {
    cwd: "/home/dev/site",
    env: { ENTER_SITE_ENV: "production" },
  });
  assert.equal(config.turbopack, undefined);
});

test("ENTER_TURBOPACK_ROOT overrides the default root", async () => {
  const config = await resolve(PHASE_PRODUCTION_BUILD, {
    cwd: "/workspace/build-abc123",
    env: { ENTER_TURBOPACK_ROOT: "/mnt/shared" },
  });
  assert.equal(config.turbopack.root, "/mnt/shared");
});

test("a project-provided turbopack.root wins over the platform default", async () => {
  const config = await resolve(PHASE_PRODUCTION_BUILD, {
    cwd: "/workspace/build-abc123",
    project: { turbopack: { root: "/workspace/custom" } },
  });
  assert.equal(config.turbopack.root, "/workspace/custom");
});

test("source-annotation rules are kept alongside the root", async () => {
  const config = await resolve(PHASE_PRODUCTION_BUILD, { cwd: "/workspace/build-abc123" });
  assert.ok(config.turbopack.rules["*.tsx"], "tsx rule present for preview builds");
});

test("a slashless static export keeps its public path across metadata, language links and Markdown", async () => {
  const config = await resolve(PHASE_PRODUCTION_BUILD, { project: { trailingSlash: false } });
  assert.equal(config.trailingSlash, false);
  const previous = process.env.ENTER_SITE_TRAILING_SLASH;
  process.env.ENTER_SITE_TRAILING_SLASH = config.env.ENTER_SITE_TRAILING_SLASH;
  try {
    const pathname = localizedPath("en", "/about/");
    assert.equal(pathname, "/en/about");
    assert.equal(switchLanguagePath(pathname, "de", ["en", "de"]), "/de/about");
    assert.equal(markdownUrlPath(pathname), "/en/about.md");
  } finally {
    if (previous === undefined) delete process.env.ENTER_SITE_TRAILING_SLASH;
    else process.env.ENTER_SITE_TRAILING_SLASH = previous;
  }
});
