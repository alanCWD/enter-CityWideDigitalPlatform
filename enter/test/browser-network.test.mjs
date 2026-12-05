import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { test } from "node:test";
import { Cdp, findChrome, launchChrome, launchConfinedChrome, serveDist } from "../lib/cdp.mjs";

function scratch(t, prefix) {
  const base = path.resolve(".test-runtime");
  mkdirSync(base, { recursive: true });
  const dir = mkdtempSync(path.join(base, prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// A fake browser that records its argv; `sandboxError` mimics Chrome refusing to start sandboxed.
function recordingChrome(t, { sandboxError = false } = {}) {
  const dir = scratch(t, "chrome-args-");
  const executable = path.join(dir, "chrome.mjs");
  writeFileSync(executable, `#!${process.execPath}
    import { appendFileSync } from "node:fs";
    const args = process.argv.slice(2);
    appendFileSync(${JSON.stringify(path.join(dir, "launches.jsonl"))}, JSON.stringify(args) + "\\n");
    if (${sandboxError} && !args.includes("--no-sandbox")) {
      process.stderr.write("FATAL:zygote_host_impl_linux.cc No usable sandbox! Update your kernel or use --no-sandbox\\n");
      process.exit(1);
    }
    process.stderr.write("DevTools listening on ws://127.0.0.1:12345/fixture\\n");
    setInterval(() => {}, 1000);
  `, { mode: 0o700 });
  return { executable, launches: () => readFileSync(path.join(dir, "launches.jsonl"), "utf8").trim().split("\n").map(line => JSON.parse(line)) };
}

test("Chrome is launched only with the owned loopback proxy and resolver confinement", async (t) => {
  const fixture = recordingChrome(t);
  await assert.rejects(launchChrome(fixture.executable), /owned loopback proxy/);
  const browser = await launchChrome(fixture.executable, { proxyOrigin: "http://127.0.0.1:4567" });
  await browser.close();
  const [args] = fixture.launches();
  for (const flag of [
    "--proxy-server=http://127.0.0.1:4567",
    "--proxy-bypass-list=<-loopback>",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE ::1",
    "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
    "--disable-background-networking",
  ]) assert.ok(args.includes(flag), `missing ${flag}`);
  assert.ok(!args.includes("--no-sandbox"), "Chrome's sandbox stays on where it can start");
});

test("Chrome falls back to --no-sandbox only when it reports no usable sandbox, keeping the confinement", async (t) => {
  const fixture = recordingChrome(t, { sandboxError: true });
  const browser = await launchChrome(fixture.executable, { proxyOrigin: "http://127.0.0.1:4567" });
  await browser.close();
  const [first, second] = fixture.launches();
  assert.ok(!first.includes("--no-sandbox"));
  assert.ok(second.includes("--no-sandbox"));
  assert.ok(second.includes("--proxy-server=http://127.0.0.1:4567"));
  assert.ok(second.includes("--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE ::1"));
});

const MAC_CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const realChrome = findChrome() || (existsSync(MAC_CHROME) ? MAC_CHROME : null);

test("page code in browser-check reaches only the served build", { skip: realChrome ? false : "Chrome/Chromium not found (set CHROME_PATH)", timeout: 60000 }, async (t) => {
  // A second loopback listener stands in for a host service; it must never see a request.
  const hits = [];
  const canary = http.createServer((request, response) => { hits.push(request.url); response.writeHead(200, { "Access-Control-Allow-Origin": "*" }).end("reached"); });
  await new Promise(resolve => canary.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => canary.close(resolve)));
  const canaryOrigin = `http://127.0.0.1:${canary.address().port}`;

  const dist = scratch(t, "confined-dist-");
  writeFileSync(path.join(dist, "same.txt"), "same-origin");
  const targets = ["http://example.com/", "http://169.254.169.254/latest/meta-data/", "http://10.255.255.1/", `${canaryOrigin}/fetch`, "http://localhost:9/"];
  writeFileSync(path.join(dist, "index.html"), `<!doctype html><title>t</title><script>
    new Image().src = ${JSON.stringify(`${canaryOrigin}/image`)};
    window.__results = Promise.all([location.origin + "/same.txt", ...${JSON.stringify(targets)}].map(url =>
      fetch(url, { signal: AbortSignal.timeout(5000) }).then(r => r.text().then(body => ({ url, ok: r.ok, body })), e => ({ url, error: String(e) }))));
  </script>`);

  const server = await serveDist(dist);
  t.after(() => server.close());
  const browser = await launchConfinedChrome(realChrome, server.origin);
  t.after(() => browser.close());
  const cdp = await Cdp.connect(browser.endpoint);
  t.after(() => cdp.close());
  const { targetId } = await cdp.send("Target.createTarget", { url: `${server.origin}/` });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  let results;
  for (let attempt = 0; attempt < 50 && !results; attempt++) {
    const { result } = await cdp.send("Runtime.evaluate", { expression: "window.__results ? window.__results.then(r => JSON.stringify(r)) : null", awaitPromise: true, returnByValue: true }, sessionId);
    if (result.value) results = JSON.parse(result.value);
    else await new Promise(resolve => setTimeout(resolve, 200));
  }
  assert.ok(results, "page script did not run");
  assert.deepEqual(results[0], { url: `${server.origin}/same.txt`, ok: true, body: "same-origin" });
  for (const result of results.slice(1)) assert.ok(result.error || !result.ok, `${result.url} was reachable: ${JSON.stringify(result)}`);
  assert.deepEqual(hits, [], "another loopback service received page requests");
  assert.ok(browser.transport.stats.blocked > 0, "blocked requests are seen by the owned proxy");
});
