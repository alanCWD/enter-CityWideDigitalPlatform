import assert from "node:assert/strict";
import { createServer, request } from "node:http";
import { createRequire } from "node:module";
import test from "node:test";

import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

import { withEnter } from "../next.mjs";

const require = createRequire(import.meta.url);
const { blockCrossSiteDEV } = require("next/dist/server/lib/router-utils/block-cross-site-dev.js");

async function configuredOrigins() {
  const previous = process.env.ENTER_ALLOWED_DEV_ORIGINS;
  process.env.ENTER_ALLOWED_DEV_ORIGINS = "env-preview.example";
  try {
    const config = await withEnter(async () => ({ allowedDevOrigins: ["project-preview.example", "[::1]"] }))(
      PHASE_DEVELOPMENT_SERVER, {},
    );
    return config.allowedDevOrigins;
  } finally {
    if (previous === undefined) delete process.env.ENTER_ALLOWED_DEV_ORIGINS;
    else process.env.ENTER_ALLOWED_DEV_ORIGINS = previous;
  }
}

async function guardServer(t) {
  const allowed = await configuredOrigins();
  const server = createServer((request, response) => {
    // Match the sandbox's `next dev --hostname 0.0.0.0`: an IPv4 listener's
    // configured hostname does not implicitly admit the 127.0.0.1 Origin.
    if (blockCrossSiteDEV(request, response, allowed, "0.0.0.0")) return;
    response.writeHead(204).end();
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  return `http://127.0.0.1:${server.address().port}`;
}

function requestStatus(url, headers) {
  return new Promise((resolve, reject) => {
    const outgoing = request(url, { headers, signal: AbortSignal.timeout(2000) }, response => {
      response.resume();
      response.once("end", () => resolve(response.statusCode));
    });
    outgoing.once("error", reject);
    outgoing.end();
  });
}

test("Next's real HMR guard admits exact IPv4 loopback and preserves reviewed origins", async t => {
  const server = await guardServer(t);
  for (const host of [
    "127.0.0.1", "localhost", "child.localhost", "p1.live-preview.enter.pro", "p1.preview-beta.enter.pro",
    "p1.preview-beta.enterapp.pro", "p1-preview.dev.knoffice.tech", "enter.converge.ai", "beta.enter.pro",
    "env-preview.example", "project-preview.example", "[::1]",
  ]) {
    const status = await requestStatus(`${server}/_next/webpack-hmr`, { Origin: `http://${host}:40001` });
    assert.equal(status, 204, `Next rejected the reviewed HMR Origin ${host}`);
  }
  for (const origin of [
    "http://127.0.0.2:40001", "https://127.0.0.1.evil.example", "https://unreviewed.example", "null",
    // Published sites, snapshot previews and unrelated platform hosts are user content.
    "https://0af14102d01e433aa0b97fd7058ff963.prod.enter.pro",
    "https://93f9f77db51642808bf7455ceb4010cb-latest.preview.enter.pro",
    "https://6bdc124d2cb94632b8eb9da72c754346-latest.preview.enterapp.pro",
    "https://x.preview-version.dev.knoffice.tech", "https://attacker.pages.dev", "https://evil.converge.ai",
    "https://evil.knoffice.tech", "https://a.b.live-preview.enter.pro", "https://user1.enter.pro",
  ]) {
    const status = await requestStatus(`${server}/_next/webpack-hmr`, { Origin: origin });
    assert.equal(status, 403, `Next admitted the unreviewed HMR Origin ${origin}`);
  }
});

test("Next's real script guard accepts loopback Referer without opening arbitrary cross-site access", async t => {
  const server = await guardServer(t);
  for (const [host, expected] of [
    ["127.0.0.1", 204], ["p1.live-preview.enter.pro", 204], ["x-latest.preview.enter.pro", 403], ["unreviewed.example", 403],
  ]) {
    const status = await requestStatus(`${server}/_next/static/chunks/app.js`, {
      "Sec-Fetch-Mode": "no-cors", "Sec-Fetch-Site": "cross-site", Referer: `http://${host}:40001/`,
    });
    assert.equal(status, expected, `unexpected Next script policy for ${host}`);
  }
});
