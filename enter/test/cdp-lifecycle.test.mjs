import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, watch, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { launchChrome } from "../lib/cdp.mjs";

const PROXY = { proxyOrigin: "http://127.0.0.1:9" };

function waitForFile(file, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const finish = () => {
      if (!existsSync(file)) return;
      clearTimeout(timer);
      observer.close();
      resolve(readFileSync(file, "utf8"));
    };
    const observer = watch(path.dirname(file), finish);
    const timer = setTimeout(() => {
      observer.close();
      reject(new Error(`Fixture did not produce ${path.basename(file)}`));
    }, timeoutMs);
    finish();
  });
}

function fakeChrome(t, { tailWriter = false, failStartup = false } = {}) {
  const control = mkdtempSync(path.join(tmpdir(), "enter-cdp-fixture-"));
  const executable = path.join(control, "chrome.mjs");
  const release = path.join(control, "release");
  const receipt = path.join(control, "writer-exited");
  const metadata = path.join(control, "process.json");
  writeFileSync(path.join(control, "writer.mjs"), `
    import { existsSync, watch, writeFileSync } from "node:fs";
    const [profile, control] = process.argv.slice(2);
    writeFileSync(profile + "/live", "the final writer still owns this profile");
    const observer = watch(control, () => {
      if (!existsSync(control + "/release")) return;
      try {
        writeFileSync(profile + "/last-write", "written before stderr closes");
        writeFileSync(control + "/writer-exited", "last write succeeded");
      } catch (error) {
        writeFileSync(control + "/writer-exited", error.code);
      }
      observer.close();
      process.exit(0);
    });
    process.send("ready");
  `);
  writeFileSync(executable, `#!${process.execPath}
    import { spawn } from "node:child_process";
    import { writeFileSync } from "node:fs";
    const control = ${JSON.stringify(control)};
    const profile = process.argv.find(arg => arg.startsWith("--user-data-dir=")).slice(16);
    writeFileSync(control + "/process.json", JSON.stringify({ pid: process.pid, profile }));
    if (${failStartup}) {
      process.stderr.write("fixture startup failure\\n");
      process.exit(7);
    }
    const ready = () => process.stderr.write("DevTools listening on ws://127.0.0.1:12345/fixture\\n");
    if (${tailWriter}) {
      const writer = spawn(process.execPath, [control + "/writer.mjs", profile, control], {
        stdio: ["ignore", "ignore", process.stderr, "ipc"],
      });
      writer.once("message", ready);
    } else {
      writeFileSync(profile + "/live", "owned profile");
      ready();
    }
    setInterval(() => {}, 1000);
  `, { mode: 0o700 });
  t.after(async () => {
    writeFileSync(release, "release owned writer");
    if (tailWriter) await waitForFile(receipt);
    const { profile } = JSON.parse(readFileSync(metadata, "utf8"));
    await rm(profile, { recursive: true, force: true });
    await rm(control, { recursive: true, force: true });
  });
  return { executable, release, receipt, metadata };
}

test("Chrome cleanup waits for the last stdio writer before removing its profile", async (t) => {
  const fixture = fakeChrome(t, { tailWriter: true });
  const browser = await launchChrome(fixture.executable, PROXY);
  const { profile } = JSON.parse(readFileSync(fixture.metadata, "utf8"));
  const closing = browser.close();
  try {
    assert.equal(existsSync(path.join(profile, "live")), true, "the writer has not been released yet");
  } finally {
    writeFileSync(fixture.release, "finish the owned writer");
  }
  await closing;
  assert.equal(await waitForFile(fixture.receipt), "last write succeeded");
  assert.equal(existsSync(profile), false);
});

test("concurrent Chrome close calls finish one owned cleanup", async (t) => {
  const fixture = fakeChrome(t);
  const browser = await launchChrome(fixture.executable, PROXY);
  const { profile } = JSON.parse(readFileSync(fixture.metadata, "utf8"));
  await Promise.all([browser.close(), browser.close()]);
  assert.equal(existsSync(profile), false);
});

test("an early Chrome exit reports its cause after cleaning the owned profile", async (t) => {
  const fixture = fakeChrome(t, { failStartup: true });
  await assert.rejects(launchChrome(fixture.executable, PROXY), /Chrome exited early \(7\).*fixture startup failure/s);
  const { profile } = JSON.parse(readFileSync(fixture.metadata, "utf8"));
  assert.equal(existsSync(profile), false);
});

test("a writer that never closes makes cleanup fail within its deadline without deleting a live profile", { timeout: 10000 }, async (t) => {
  const fixture = fakeChrome(t, { tailWriter: true });
  const browser = await launchChrome(fixture.executable, PROXY);
  const { profile } = JSON.parse(readFileSync(fixture.metadata, "utf8"));
  await assert.rejects(browser.close(), /Chrome cleanup timed out/);
  assert.equal(existsSync(path.join(profile, "live")), true);
  writeFileSync(fixture.release, "finish after timeout");
  assert.equal(await waitForFile(fixture.receipt), "last write succeeded");
});
