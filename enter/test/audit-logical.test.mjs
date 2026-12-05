import assert from "node:assert/strict";
import { createHash, randomUUID, X509Certificate } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { createServer, request as httpRequest } from "node:http";
import tls from "node:tls";
import path from "node:path";
import test from "node:test";
import { canonicalLogicalOrigin, fetchThroughAuditTransport, loopbackTransport, verifiedLogicalOrigin } from "../lib/seo/audit-network.mjs";

function directory(t) {
  const root = path.resolve(".test-runtime", `logical-${randomUUID()}`); mkdirSync(root, { recursive: true });
  t.after(() => rmSync(root, { recursive: true, force: true })); return root;
}
async function listen(server, t) {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve))); return `http://127.0.0.1:${server.address().port}`;
}
function connect(proxy, authority) {
  return new Promise((resolve, reject) => {
    const request = httpRequest(proxy, { method: "CONNECT", path: authority });
    request.on("connect", (response, socket) => resolve({ status: response.statusCode, socket }));
    request.on("error", reject); request.end();
  });
}

test("logical origin comes only from a matching host injection, never a configured third-party origin", () => {
  const origin = "https://synthetic.example.invalid", site = { origin, origin_source: "platform" };
  assert.equal(verifiedLogicalOrigin(site, { ENTER_SITE_ORIGIN: origin }), origin);
  assert.equal(verifiedLogicalOrigin(site, {}), null);
  assert.equal(verifiedLogicalOrigin({ ...site, origin_source: "seo_config" }, { ENTER_SITE_ORIGIN: origin }), null);
  assert.equal(verifiedLogicalOrigin(site, { ENTER_SITE_ORIGIN: "https://other.example.invalid" }), null);
  // The build normalizes ENTER_SITE_ORIGIN; a trailing slash or letter case must not disable logical audits.
  for (const injected of [origin + "/", ` ${origin}/ `, "https://Synthetic.Example.invalid/"]) {
    assert.equal(verifiedLogicalOrigin(site, { ENTER_SITE_ORIGIN: injected }), origin, injected);
  }
  for (const injected of [origin + "/path", origin + "/?q=1", "https://user:pw@synthetic.example.invalid/", "http://synthetic.example.invalid/"]) {
    assert.equal(verifiedLogicalOrigin(site, { ENTER_SITE_ORIGIN: injected }), null, injected);
  }
  for (const value of ["http://synthetic.example.invalid", "https://127.0.0.1", "https://site.localhost", origin + "/", origin + "/path", origin + "?query=x", "https://user:password@synthetic.example.invalid"]) {
    assert.throws(() => canonicalLogicalOrigin(value), /host-verified/);
    assert.equal(verifiedLogicalOrigin({ origin: value, origin_source: "platform" }, { ENTER_SITE_ORIGIN: value }), null);
  }
});

test("Node and TLS CONNECT requests retain the logical HTTPS URL while only the owned loopback is contacted", async t => {
  const root = directory(t), logical = "https://synthetic.example.invalid";
  const html = `<!doctype html><html><head><link rel="canonical" href="${logical}/en/"></head><body><a href="/en/">Home</a></body></html>`;
  const requests = []; let foreignRequests = 0;
  const owned = createServer((request, response) => {
    requests.push({ path: request.url, host: request.headers.host, proto: request.headers["x-forwarded-proto"], cookie: request.headers.cookie, authorization: request.headers.authorization });
    if (request.url === "/redirect") { response.writeHead(302, { Location: "https://foreign.example.invalid/private" }).end(); return; }
    response.writeHead(200, { "Content-Type": "text/html" }).end(html);
  });
  const foreign = createServer((_request, response) => { foreignRequests++; response.end("unreachable"); });
  const origin = await listen(owned, t), otherOrigin = await listen(foreign, t), tlsDirectory = path.join(root, "tls");
  const transport = await loopbackTransport(origin + "/en/", { logicalOrigin: logical, tlsDirectory }); t.after(() => transport.close());
  assert(existsSync(path.join(tlsDirectory, "key.pem")));
  const cert = readFileSync(path.join(tlsDirectory, "cert.pem"));
  assert.equal(transport.spki, createHash("sha256").update(new X509Certificate(cert).publicKey.export({ type: "spki", format: "der" })).digest("base64"));
  const nodeResponse = await fetchThroughAuditTransport(new Request(logical + "/en/", { headers: { Cookie: "fixture", Authorization: "fixture" } }), transport.origin);
  assert.equal(nodeResponse.url, logical + "/en/"); assert.equal(nodeResponse.status, 200); assert.equal(await nodeResponse.text(), html);
  const cancelled = await connect(transport.origin, "synthetic.example.invalid:443");
  cancelled.socket.resetAndDestroy();
  const tunnel = await connect(transport.origin, "synthetic.example.invalid:443"); assert.equal(tunnel.status, 200);
  const secure = tls.connect({ socket: tunnel.socket, servername: "synthetic.example.invalid", ca: cert });
  const received = new Promise((resolve, reject) => { let value = ""; secure.on("data", chunk => { value += chunk; }); secure.on("end", () => resolve(value)); secure.on("error", reject); });
  await new Promise((resolve, reject) => { secure.once("secureConnect", resolve); secure.once("error", reject); });
  secure.write("GET /en/ HTTP/1.1\r\nHost: synthetic.example.invalid\r\nConnection: close\r\n\r\n");
  assert((await received).includes(html));
  assert.equal(requests.length, 2);
  for (const request of requests) { assert.equal(request.host, "synthetic.example.invalid"); assert.equal(request.proto, "https"); assert.equal(request.path, "/en/"); assert.equal(request.cookie, undefined); assert.equal(request.authorization, undefined); }
  for (const forbidden of [otherOrigin + "/", origin + "/en/", "https://foreign.example.invalid/"]) {
    const response = await fetchThroughAuditTransport(new Request(forbidden), transport.origin); assert.equal(response.status, 403); await response.body.cancel();
  }
  const redirect = await fetchThroughAuditTransport(new Request(logical + "/redirect"), transport.origin); assert.equal(redirect.status, 403); await redirect.body.cancel();
  for (const authority of ["foreign.example.invalid:443", "synthetic.example.invalid:444", "127.0.0.1:443"]) { const denied = await connect(transport.origin, authority); assert.equal(denied.status, 403); denied.socket.destroy(); }
  assert.equal(foreignRequests, 0); assert.equal(transport.stats.tls_connections, 2); assert(transport.stats.blocked >= 7);
  await transport.close(); assert.equal(existsSync(tlsDirectory), false);
  await assert.rejects(fetch(transport.origin, { signal: AbortSignal.timeout(500) }));
});
