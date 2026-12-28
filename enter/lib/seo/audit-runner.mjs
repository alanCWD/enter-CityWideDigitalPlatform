import { spawn } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { findChrome, resolveDistFile } from "../cdp.mjs";
import { attr, parsePage } from "../pages.mjs";
import { containedPath, regularBytes, sha256, writeContainedFile } from "../runtime-files.mjs";
import { parseStrictJson } from "../strict-json.mjs";
import { createCheckProgress } from "./progress.mjs";
import { directNoindex, sameDisplayURL } from "./audit-path.mjs";
import { probePage } from "./client-page-probe.mjs";
import { observeLivePage } from "./live-probe.mjs";
import { liveTransport } from "./live-transport.mjs";
import { PAGE_TIMEOUT_MS } from "./page-budget.mjs";
import { aggregateSeomator, combineAuditResults, CONCAT_FORMULA, AUDIT_ENGINE, AUDIT_METHOD, AUDIT_SCHEMA_VERSION, CONCAT_REFERENCE_COMMIT, SEOMATOR_CATEGORIES } from "./audit.mjs";
import { canonicalLogicalOrigin, confinedChromeFlags, exactLoopbackUrl, loopbackTransport } from "./audit-network.mjs";

export const AUDIT_VERSIONS = { lighthouse: "12.8.2", seomator: "3.0.1" };
export const AUDIT_LIMITS = { engine_ms: PAGE_TIMEOUT_MS, raw_report_bytes: 32 * 1024 * 1024, raw_total_bytes: 64 * 1024 * 1024, log_bytes: 16384, requests: 2048, response_bytes: 4 * 1024 * 1024, network_bytes: 64 * 1024 * 1024 };
const packages = { lighthouse: "lighthouse", seomator: "@seomator/seo-audit" };
const cliFiles = { lighthouse: "cli/index.js", seomator: "dist/cli.js" };
const object = value => value && typeof value === "object" && !Array.isArray(value);
const failure = (status, code, message, version = null, extra = {}) => ({ version, status, code, message, ...extra });

function manifestFor(filename, name) {
  let directory = path.dirname(realpathSync(filename));
  for (let i = 0; i < 8; i++) {
    const candidate = path.join(directory, "package.json");
    if (existsSync(candidate)) { const manifest = JSON.parse(readFileSync(candidate, "utf8")); if (manifest.name === name) return { directory, manifest }; }
    const parent = path.dirname(directory); if (parent === directory) break; directory = parent;
  }
  throw Object.assign(new Error("Audit executable is not from its pinned npm package"), { code: "AUDIT_DEPENDENCY_INVALID" });
}

export function resolveAuditTool(engine, env = process.env) {
  const key = engine === "lighthouse" ? "ENTER_LIGHTHOUSE_BIN" : "ENTER_SEOMATOR_BIN";
  let executable = env[key];
  if (executable && (!path.isAbsolute(executable) || !existsSync(executable))) throw Object.assign(new Error(`${key} must name an absolute existing installed executable; install ${packages[engine]}@${AUDIT_VERSIONS[engine]}`), { code: "AUDIT_DEPENDENCY_MISSING" });
  if (!executable) {
    const globalCandidates = (env.PATH || "").split(path.delimiter).filter(Boolean)
      .map(directory => path.join(directory, engine === "seomator" ? "seomator" : "lighthouse"))
      .filter(candidate => !candidate.includes(`${path.sep}node_modules${path.sep}`) && existsSync(candidate));
    for (const candidate of globalCandidates) {
      try { if (manifestFor(candidate, packages[engine]).manifest.version === AUDIT_VERSIONS[engine]) { executable = candidate; break; } }
      catch { /* Continue to the next installed image tool, never to a project bin wrapper. */ }
    }
    // Anchor development fallback to this checker's own package, never ancestor project dependencies.
    const ownPackage = fileURLToPath(new URL("../../../node_modules/", import.meta.url));
    const local = path.join(ownPackage, packages[engine], cliFiles[engine]);
    if (!executable && existsSync(local)) executable = local;
  }
  if (!executable || !existsSync(executable)) throw Object.assign(new Error(`Install ${packages[engine]}@${AUDIT_VERSIONS[engine]} with pnpm install --frozen-lockfile, or set ${key} to the trusted image's installed executable; runtime installs are disabled`), { code: "AUDIT_DEPENDENCY_MISSING" });
  executable = realpathSync(executable);
  const { manifest } = manifestFor(executable, packages[engine]);
  if (manifest.version !== AUDIT_VERSIONS[engine]) throw Object.assign(new Error(`Expected ${packages[engine]}@${AUDIT_VERSIONS[engine]}; installed version does not match the lock`), { code: "AUDIT_DEPENDENCY_VERSION", version: manifest.version });
  return { executable, version: manifest.version };
}

export function runEngineProcess(executable, args, { directory, env, timeoutMs, signal, nodeArgs = [] } = {}) {
  return new Promise(resolve => {
    const child = spawn(process.execPath, [...nodeArgs, executable, ...args], { cwd: directory, env, detached: process.platform !== "win32", stdio: ["ignore", "pipe", "pipe"] });
    let settled = false, log = Buffer.alloc(0), timedOut = false;
    const capture = chunk => { log = Buffer.concat([log, chunk]); if (log.length > AUDIT_LIMITS.log_bytes) log = log.subarray(-AUDIT_LIMITS.log_bytes); };
    child.stdout.on("data", capture); child.stderr.on("data", capture);
    const terminate = (kind = "SIGKILL") => {
      if (!child.pid) return;
      try {
        if (process.platform === "win32") child.kill(kind);
        else process.kill(-child.pid, kind);
      } catch (error) {
        if (error.code !== "ESRCH") console.error(`Cannot stop audit engine group: ${error.code}`);
      }
    };
    let forceStop;
    const abort = () => {
      if (settled || timedOut) return;
      timedOut = true;
      // Chrome runs in its own process group. Let the launcher's signal
      // handler close it before forcibly stopping a non-responsive engine.
      terminate("SIGTERM");
      forceStop = setTimeout(terminate, 2000);
    };
    const timer = setTimeout(abort, timeoutMs);
    signal?.addEventListener("abort", abort, { once: true });
    const finish = (exitCode, spawnError) => {
      if (settled) return; settled = true; clearTimeout(timer); clearTimeout(forceStop); signal?.removeEventListener("abort", abort); terminate();
      // Generated-source output remains local and bounded; never include it in the public report.
      writeFileSync(path.join(directory, "engine.log"), log);
      const dependencyMissing = /(?:Cannot find (?:module|package)|ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND|Could not locate the bindings file|NODE_MODULE_VERSION|compiled against a different Node)/.test(log.toString("utf8"));
      resolve({ exitCode, timedOut, spawnError, dependencyMissing });
    };
    child.on("error", error => finish(null, error)); child.on("close", code => finish(code));
    if (signal?.aborted) abort();
  });
}

function readEngineReport(filename) {
  return parseStrictJson(regularBytes(filename, AUDIT_LIMITS.raw_report_bytes), "audit engine report");
}

// A failed bootstrap can hide a client redirect and give the static shell a
// misleading score. Only require modern Next scripts declared by this document.
export function checkStartupScripts(document, engineUrl, data) {
  const requests = data.audits["network-requests"]?.details?.items || [];
  const loaded = new Set(requests.filter(r => r.statusCode >= 200 && r.statusCode < 300 &&
    /(?:java|ecma)script/i.test(r.mimeType)).map(r => r.url));
  for (const script of document.querySelectorAll("script[src]")) {
    if (attr(script, "nomodule") !== null) continue;
    const url = new URL(attr(script, "src"), engineUrl);
    if (url.pathname.includes("/_next/static/") && !loaded.has(url.href)) {
      throw Object.assign(new Error("A required Next.js startup script did not load"), { code: "AUDIT_STARTUP_UNCONFIRMED" });
    }
  }
}

function cleanEngineEnvironment({ directory, scratch, chrome, target, transport, logicalOrigin, spki, tool }) {
  const env = { PATH: process.env.PATH || "", HOME: path.join(directory, "home"), TMPDIR: scratch, TMP: scratch, TEMP: scratch,
    LANG: "C.UTF-8", CI: "1", NO_COLOR: "1", CHROME_PATH: chrome, PUPPETEER_EXECUTABLE_PATH: chrome, PUPPETEER_SKIP_DOWNLOAD: "true", PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: "1", PLAYWRIGHT_BROWSERS_PATH: "0", NODE_NO_WARNINGS: "1",
    ENTER_AUDIT_TARGET: target, ENTER_AUDIT_BROWSER_TRANSPORT: transport, ENTER_AUDIT_LOGICAL_ORIGIN: logicalOrigin || "", ENTER_AUDIT_TLS_SPKI: spki || "", ENTER_AUDIT_TOOL_CLI: tool };
  mkdirSync(env.HOME);
  return env;
}

export async function runAudit({ root = process.cwd(), url, logicalOrigin = null, outputDir = "reports/seo/enter-seo", timeoutMs = AUDIT_LIMITS.engine_ms, onProgress, source = "local-dist", sourceCommit = process.env.ENTER_SEO_COMMIT || null, artifactSha256 = null, signal, verifyAccess = false, progress, live = null } = {}) {
  signal?.throwIfAborted();
  root = realpathSync(root); url = exactLoopbackUrl(url).href;
  if (logicalOrigin) logicalOrigin = canonicalLogicalOrigin(logicalOrigin);
  if (live !== null && (!live || !logicalOrigin || live.origin !== logicalOrigin || !Array.isArray(live.mounts) ||
      typeof live.commit !== "string" || !/^[a-f0-9]{40}$/.test(live.commit))) {
    throw Object.assign(new Error("Invalid published measurement grant"), { code: "AUDIT_TARGET_INVALID" });
  }
  const transportOrigin = new URL(url).origin;
  const engineUrl = logicalOrigin ? `${logicalOrigin}${new URL(url).pathname}` : url;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > AUDIT_LIMITS.engine_ms) throw new Error(`Audit timeout must be 1000..${PAGE_TIMEOUT_MS} milliseconds`);
  const relativeDirectory = path.relative(root, path.resolve(root, outputDir));
  const parent = containedPath(root, relativeDirectory, { missing: true }); mkdirSync(parent, { recursive: true });
  const directory = path.join(parent, `run-${randomUUID()}`); mkdirSync(directory);
  // Chromium's Unix singleton sockets need a short owned path; never use OS temporary directories.
  const scratch = path.resolve(process.env.ENTER_AUDIT_SCRATCH_ROOT || process.cwd(), `.ca-${randomUUID().slice(0, 8)}`);
  if (Buffer.byteLength(scratch) > 60) throw Object.assign(new Error("Set ENTER_AUDIT_SCRATCH_ROOT to a short existing workspace directory for Chromium Unix sockets"), { code: "AUDIT_SCRATCH_PATH" });
  mkdirSync(scratch, { mode: 0o700 });
  const audit = { schema_version: AUDIT_SCHEMA_VERSION, engine: AUDIT_ENGINE, method: AUDIT_METHOD, reference_commit: CONCAT_REFERENCE_COMMIT, scope: "url", device: "desktop", url: engineUrl, generated_at: new Date().toISOString(),
    status: "failed", partial: true, engines: {}, dimensions: [], coverage: { status: "partial", sampled_urls: [engineUrl], coverage_complete: false },
    warnings: ["Candidate build measured through owned local transport; published TLS certificates, CDN and public network behavior are unassessed"],
    provenance: { source, transport: "exact-loopback", logical_origin: logicalOrigin, transport_origin: transportOrigin,
      network_mapping: logicalOrigin ? "verified-origin-to-owned-loopback-v1" : "exact-loopback-v1", logical_origin_source: logicalOrigin ? "host-site-origin" : "unassessed", public_tls: "unassessed", public_cdn: "unassessed",
      source_commit: sourceCommit, artifact_sha256: artifactSha256, raw_reports: [], limits: { ...AUDIT_LIMITS, engine_ms: timeoutMs } } };
  if (live) {
    Object.assign(audit.provenance, { source: "published", transport: "guarded-https",
      network_mapping: "verified-public-https-v1", published_commit: live.commit });
    audit.warnings = ["Anonymous published measurement via a restricted HTTPS proxy; public TLS and CDN behavior are unassessed"];
    signal = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)].filter(Boolean));
  }
  progress ??= createCheckProgress({ root, phase: source === "local-workerd" ? "runtime_checks" : "build_and_checks", total: 0, resume: true });
  const routePath = new URL(url).pathname;
  const phase = (name, status) => { progress?.enginePhase(name, status, routePath); onProgress?.({ phase: name, phase_status: status, route_path: routePath }); };
  const chrome = findChrome();
  let transport;
  try {
    const tlsDirectory = path.join(scratch, "tls");
    transport = live
      ? await liveTransport({ origin: logicalOrigin, mounts: live.mounts, supabaseRef: live.supabaseRef, path: routePath, tlsDirectory, signal })
      : await loopbackTransport(url, { logicalOrigin, tlsDirectory });
  } catch (error) {
    if (live) {
      rmSync(scratch, { recursive: true, force: true });
      throw Object.assign(new Error("AUDIT_ACCESS_UNCONFIRMED"), { code: "AUDIT_ACCESS_UNCONFIRMED" });
    }
    for (const engine of ["lighthouse", "seomator"]) {
      let version = null; try { version = resolveAuditTool(engine).version; } catch { /* Dependency absence is represented below. */ }
      audit.engines[engine] = failure("unavailable", error.code || "AUDIT_TRANSPORT_UNAVAILABLE", error.message, version);
      phase(engine, "unavailable");
    }
    audit.warnings.push("Logical HTTPS mapping is unavailable; no local-only score was substituted");
    rmSync(scratch, { recursive: true, force: true });
    writeContainedFile(root, path.relative(root, path.join(directory, "audit.json")), `${JSON.stringify(audit, null, 2)}\n`);
    return audit;
  }
  let rawTotal = 0;
  function receipt(engine, filename) {
    const data = regularBytes(filename, AUDIT_LIMITS.raw_report_bytes);
    if (rawTotal + data.length > AUDIT_LIMITS.raw_total_bytes) { rmSync(filename); throw new Error("Audit raw report total exceeds 64 MiB"); }
    rawTotal += data.length;
    audit.provenance.raw_reports.push({ engine, file: path.relative(root, filename).split(path.sep).join("/"), bytes: data.length, sha256: sha256(data) });
  }
  function writeRaw(engine, filename, value) {
    const bytes = Buffer.from(JSON.stringify(value));
    // These derived artifacts are conveniences for local inspection. Never
    // evict an original, verified engine receipt to fit a second copy.
    if (bytes.length > AUDIT_LIMITS.raw_report_bytes || rawTotal + bytes.length > AUDIT_LIMITS.raw_total_bytes) {
      audit.warnings.push("Derived " + path.basename(filename) + " omitted to stay within the local artifact limit");
      return;
    }
    writeFileSync(filename, bytes); receipt(engine, filename);
  }
  // Each engine must read the target itself. Share the route budget and
  // deadline, but never attribute a failed subresource to both engines.
  const documents = [];
  async function leg(engine) {
    let tool, connection = transport;
    const filename = path.join(directory, engine === "lighthouse" ? "lighthouse.json" : "seomator.json");
    phase(engine, "running");
    try {
      tool = resolveAuditTool(engine);
      if (!chrome) { audit.engines[engine] = failure("unavailable", "AUDIT_CHROME_MISSING", "Chrome/Chromium is required; set CHROME_PATH to an existing trusted installation", tool.version); phase(engine, "unavailable"); return null; }
      const legDirectory = path.join(directory, engine); mkdirSync(legDirectory);
      if (live) {
        connection = await liveTransport({ origin: logicalOrigin, mounts: live.mounts, supabaseRef: live.supabaseRef,
          path: routePath, tlsDirectory: path.join(scratch, "tls-" + engine), signal, stats: transport.stats,
          expectedNoindex: transport.evidence.document.noindex });
        documents.push(connection.evidence);
      }
      const env = cleanEngineEnvironment({ directory: legDirectory, scratch, chrome, target: url, transport: connection.origin, logicalOrigin, spki: connection.spki, tool: tool.executable });
      // Lighthouse splits --chrome-flags on spaces; quote the one flag that contains them.
      const chromeFlags = ["--headless=new", "--no-sandbox", "--disable-dev-shm-usage", ...confinedChromeFlags(connection.origin, { spki: connection.spki })]
        .map(flag => flag.includes(" ") ? flag.replace("=", '="') + '"' : flag).join(" ");
      const args = engine === "lighthouse" ? [engineUrl, "--quiet", "--no-enable-error-reporting", `--chrome-flags=${chromeFlags}`, "--only-categories=seo,performance,accessibility,best-practices", "--preset=desktop", "--max-wait-for-load=45000", "--output=json", `--output-path=${filename}`] : ["audit", engineUrl, "-c", SEOMATOR_CATEGORIES, "--format", "json", "-o", filename, "--timeout", "30000"];
      const nodeArgs = engine === "seomator" ? ["--import", fileURLToPath(new URL("./audit-preload.mjs", import.meta.url))] : [];
      const result = await runEngineProcess(tool.executable, args, { directory: legDirectory, env, timeoutMs, signal, nodeArgs });
      if (result.timedOut) { audit.engines[engine] = failure("timeout", "AUDIT_ENGINE_TIMEOUT", "Audit engine exceeded its bounded execution time", tool.version); phase(engine, "failed"); return null; }
      if (result.dependencyMissing) throw Object.assign(new Error("Installed audit dependencies or native SQLite bindings are missing; run pnpm install --frozen-lockfile with native build support, or repair the trusted image's pinned tool installation"), { code: "AUDIT_DEPENDENCY_MISSING" });
      if (result.spawnError || (engine === "lighthouse" ? result.exitCode !== 0 : ![0, 1].includes(result.exitCode))) throw Object.assign(new Error("Installed audit engine failed; inspect its bounded local engine.log and rebuild installed dependencies if needed"), { code: "AUDIT_ENGINE_FAILED" });
      if (live && (!connection.evidence.reads || connection.evidence.unavailable || connection.evidence.startupError)) {
        throw Object.assign(new Error("Engine could not verify its document or required startup assets"), { code: "AUDIT_ENGINE_FAILED" });
      }
      const data = readEngineReport(filename);
      if (engine === "lighthouse") {
        const displayedMatches = data.finalDisplayedUrl === engineUrl ||
          (data.mainDocumentUrl === engineUrl && sameDisplayURL(engineUrl, data.finalDisplayedUrl));
        if (data.requestedUrl === engineUrl && ((data.finalUrl && data.finalUrl !== engineUrl) ||
            (data.mainDocumentUrl && data.mainDocumentUrl !== engineUrl) || (data.finalDisplayedUrl && !displayedMatches))) {
          throw Object.assign(new Error("Lighthouse observed a different final URL after navigation; the requested route has no independent desktop score"), { code: "AUDIT_ROUTE_REDIRECTED" });
        }
        if (data.runtimeError || !object(data.categories) || !object(data.audits) || data.configSettings?.formFactor !== "desktop" || data.lighthouseVersion !== tool.version || data.requestedUrl !== engineUrl || data.finalUrl !== engineUrl || !displayedMatches) throw Object.assign(new Error("Lighthouse did not produce a successful desktop report for the exact mapped URL"), { code: "AUDIT_REPORT_INVALID" });
        if (!live && source === "local-dist") {
          const dist = path.join(root, "dist");
          const file = resolveDistFile(dist, routePath);
          if (!file) throw Object.assign(new Error("Missing static document"), { code: "AUDIT_REPORT_INVALID" });
          checkStartupScripts(parsePage(dist, path.relative(dist, file)).document, engineUrl, data);
        }
      } else if (data.error === true || !Array.isArray(data.categoryResults) || data.url !== engineUrl || data.crawledPages !== 1 ||
          data.categoryResults.some(category => !object(category) || !Array.isArray(category.results))) {
        throw Object.assign(new Error("SEOmator did not produce a single-URL audit report for the exact mapped target"), { code: "AUDIT_REPORT_INVALID" });
      }
      const measured = engine === "seomator" ? aggregateSeomator(data, { sourceReport: "seomator.json", exitCode: result.exitCode }) : data;
      receipt(engine, filename);
      audit.engines[engine] = { version: tool.version, status: "completed", exit_code: result.exitCode };
      phase(engine, "completed"); return measured;
    } catch (error) {
      if (existsSync(filename) && lstatSync(filename).size > AUDIT_LIMITS.raw_report_bytes) rmSync(filename);
      const unavailable = /^AUDIT_DEPENDENCY_/.test(error.code || "");
      audit.engines[engine] = failure(unavailable ? "unavailable" : "failed", error.code || "AUDIT_REPORT_INVALID", /^AUDIT_/.test(error.code || "") ? error.message : "Engine output could not be read as a bounded, valid report; inspect the local engine log", tool?.version || error.version || null);
      phase(engine, unavailable ? "unavailable" : "failed"); return null;
    } finally {
      if (connection !== transport) await connection.close();
    }
  }
  let firstScreen;
  const onPaint = value => { firstScreen = value; };
  if (live) {
    try {
      const observation = await observeLivePage({ chrome, transport, signal, mounts: live.mounts, onPaint });
      if (live.expectNoindex ? !directNoindex(observation) : observation.status !== "ok") {
        const code = observation.status === "challenge" ? "AUDIT_CLOUDFLARE_CHALLENGE" : "AUDIT_ACCESS_UNCONFIRMED";
        throw Object.assign(new Error(code), { code, http_status: observation.http_status, observation });
      }
      audit.access_confirmed = true;
    } catch (error) {
      try { await transport.close(); } finally { rmSync(scratch, { recursive: true, force: true }); }
      throw error;
    }
  } else if (verifyAccess) {
    let reason;
    try {
      let checkScripts;
      if (source === "local-dist") {
        const dist = path.join(root, "dist");
        const file = resolveDistFile(dist, routePath);
        const { document } = parsePage(dist, path.relative(dist, file));
        checkScripts = items => checkStartupScripts(document, engineUrl, { audits: { "network-requests": { details: { items } } } });
      }
      reason = chrome ? await probePage({ chrome, transport, url: engineUrl, signal, checkScripts, onPaint }) : "AUDIT_ACCESS_UNCONFIRMED";
    } catch (error) {
      reason = error.code === "AUDIT_STARTUP_UNCONFIRMED" ? error.code : "AUDIT_ACCESS_UNCONFIRMED";
    }
    if (reason) {
      try { await transport.close(); } finally { rmSync(scratch, { recursive: true, force: true }); }
      throw Object.assign(new Error(reason), { code: reason });
    }
    audit.access_confirmed = true;
  }
  try {
    const [lighthouse, final] = await Promise.all([leg("lighthouse"), leg("seomator")]);
    // A changed main document is a route-level failure. Check every request
    // even if the corresponding engine exited without producing a report.
    const challenge = documents.find(state => state.challenge);
    if (challenge) throw Object.assign(new Error("AUDIT_CLOUDFLARE_CHALLENGE"), {
      code: "AUDIT_CLOUDFLARE_CHALLENGE", http_status: challenge.challenge,
    });
    for (const state of documents) {
      const status = state.document?.status;
      if (state.redirect || status === 401 || status === 403) {
        const observation = state.redirect ? { status: "redirect", issues: ["redirect"], http_status: status } :
          { status: "restricted", issues: [], http_status: status };
        throw Object.assign(new Error("AUDIT_ACCESS_UNCONFIRMED"), { code: "AUDIT_ACCESS_UNCONFIRMED", observation });
      }
      if (state.invalid) throw Object.assign(new Error("AUDIT_ACCESS_UNCONFIRMED"), {
        code: "AUDIT_ACCESS_UNCONFIRMED", http_status: status,
      });
    }
    phase("enter_seo_merge", "running");
    // Redirects and failed startup checks invalidate the document binding.
    const invalidPage = ["AUDIT_ROUTE_REDIRECTED", "AUDIT_STARTUP_UNCONFIRMED"].includes(audit.engines.lighthouse.code);
    if (!invalidPage && firstScreen && audit.access_confirmed) audit.first_screen = firstScreen;
    if (!invalidPage && (lighthouse || final)) {
      if (final) {
        writeRaw("seomator", path.join(directory, "final_report.json"), final);
        audit.scoring = { formula: CONCAT_FORMULA, ...final.scores_detail.seo, counts_by_group: final.counts_by_group, scores_detail: final.scores_detail };
        if (final.scores.seo === null) audit.warnings.push("SEOmator returned no applicable SEO rules; the SEO dimension is unassessed");
      }
      const { clear, merged } = combineAuditResults(lighthouse, final);
      // Keep the browser's display state in the local raw artifact only.
      clear.url = engineUrl;
      audit.dimensions = clear.dimensions;
      // Keep screenshots in the bounded local artifact, never in the public report.
      if (final?.scores.seo != null) writeRaw(AUDIT_ENGINE, path.join(directory, "clear.json"), clear);
      if (merged) writeRaw(AUDIT_ENGINE, path.join(directory, "pc.json"), merged);
    }
    if (!logicalOrigin) {
      audit.dimensions = audit.dimensions.filter(dimension => dimension.id !== "seo");
      audit.warnings.push("Public SEO semantics are unassessed: no matching host-verified HTTPS origin; raw local-only measurements are retained without a public SEO score");
    }
    const complete = Object.values(audit.engines).every(engine => engine.status === "completed") && audit.dimensions.length === 4 && audit.dimensions.some(dimension => dimension.id === "seo");
    audit.status = complete ? "completed" : audit.dimensions.length ? "partial" : "failed"; audit.partial = !complete;
    if (!complete) audit.warnings = [...(audit.warnings || []), ...Object.entries(audit.engines).filter(([, engine]) => engine.status !== "completed").map(([engine, state]) => `${engine}: ${state.code} — ${state.message}`)];
    audit.provenance.network = { ...transport.stats };
    phase("enter_seo_merge", audit.status === "failed" ? "failed" : "completed");
    return audit;
  } catch (error) {
    if (live && ["AUDIT_CLOUDFLARE_CHALLENGE", "AUDIT_ACCESS_UNCONFIRMED"].includes(error.code)) {
      delete audit.access_confirmed;
      throw error;
    }
    audit.status = "failed"; audit.dimensions = []; audit.warnings = ["Audit merge failed; no prior clear artifact or score was reused"];
    audit.error = { code: "AUDIT_MERGE_FAILED", message: error.message };
    phase("enter_seo_merge", "failed"); return audit;
  } finally {
    await transport.close();
    rmSync(scratch, { recursive: true, force: true });
    for (const engine of ["lighthouse", "seomator"]) rmSync(path.join(directory, engine, "home"), { recursive: true, force: true });
    if (!live || audit.access_confirmed) writeContainedFile(root, path.relative(root, path.join(directory, "audit.json")), `${JSON.stringify(audit, null, 2)}\n`);
  }
}
