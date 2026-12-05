import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const require = createRequire(import.meta.url);
const template = fileURLToPath(new URL("../../", import.meta.url));

test("bundled IBM Plex fonts build with the pinned compiler even when Google supplies extensionless query URLs", { timeout: 120_000 }, (t) => {
  const scratch = path.join(template, ".test-runtime");
  mkdirSync(scratch, { recursive: true });
  const root = mkdtempSync(path.join(scratch, "font-build-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "src/app"), { recursive: true });
  mkdirSync(path.join(root, "src/lib"), { recursive: true });
  mkdirSync(path.join(root, "home"));
  symlinkSync(path.join(template, "node_modules"), path.join(root, "node_modules"), "dir");
  writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "font-regression", private: true, type: "module" }));
  writeFileSync(path.join(root, "next.config.mjs"), `export default ${JSON.stringify({ output: "export", turbopack: { root: template }, experimental: { cpus: 1 } })};\n`);
  writeFileSync(path.join(root, "src/app/layout.tsx"), 'import { fontVariables } from "../lib/fonts";\nexport default function Layout({children}: {children: React.ReactNode}) { return <html lang="en"><body className={fontVariables}>{children}</body></html>; }\n');
  writeFileSync(path.join(root, "src/app/page.tsx"), 'export default function Page() { return <main>Local font build regression</main>; }\n');
  const fontModule = path.join(root, "src/lib/fonts.ts");
  writeFileSync(fontModule, 'import { IBM_Plex_Sans, IBM_Plex_Mono } from "next/font/google";\nexport const fontSans = IBM_Plex_Sans({subsets:["latin"],weight:["400","500","600"],variable:"--font-sans",display:"swap"});\nexport const fontMono = IBM_Plex_Mono({subsets:["latin"],weight:["400","500"],variable:"--font-mono",display:"swap"});\nexport const fontVariables = `${fontSans.variable} ${fontMono.variable}`;\n');
  const responses = {};
  for (const [family, weights] of [["IBM Plex Sans", "400;500;600"], ["IBM Plex Mono", "400;500"]]) {
    const url = `https://fonts.googleapis.com/css2?family=${family.replaceAll(" ", "+")}:wght@${weights}&display=swap`;
    responses[url] = `/* latin */\n@font-face { font-family: '${family}'; font-style: normal; font-weight: 400; font-display: swap; src: url(https://fonts.gstatic.com/l/font?kit=enter-regression&skey=font-key&v=v1) format('woff2'); unicode-range: U+0000-00FF; }`;
  }
  const mock = path.join(root, "google-responses.cjs");
  writeFileSync(mock, `module.exports = ${JSON.stringify(responses)};\n`);
  const env = { PATH: process.env.PATH, HOME: path.join(root, "home"), TMPDIR: root, NEXT_TELEMETRY_DISABLED: "1", NEXT_FONT_GOOGLE_MOCKED_RESPONSES: mock };
  const compile = () => spawnSync(process.execPath, [require.resolve("next/dist/bin/next"), "build", "--turbopack"], { cwd: root, env, encoding: "utf8", timeout: 55_000, maxBuffer: 4 * 1024 * 1024 });
  const broken = compile();
  assert.equal(broken.error, undefined);
  assert.notEqual(broken.status, 0);
  // Next 16.4.1 panicked on the extensionless query URL; 16.4.5 fetches it and fails on the response.
  assert.match(broken.stdout + broken.stderr, /next\/font\/google queries have exactly one entry|Error while requesting resource/);

  cpSync(path.join(template, "src/lib/fonts.ts"), fontModule);
  cpSync(path.join(template, "src/assets/fonts/ibm-plex"), path.join(root, "src/assets/fonts/ibm-plex"), { recursive: true });
  rmSync(path.join(root, ".next"), { recursive: true, force: true });
  // Any accidental Google-font request in the repaired build must fail.
  writeFileSync(mock, 'throw new Error("Local font build must never request Google Fonts");\n');
  const fixed = compile();
  assert.equal(fixed.error, undefined);
  assert.equal(fixed.status, 0, fixed.stdout + fixed.stderr);
  const html = readFileSync(path.join(root, "out/index.html"), "utf8");
  assert.match(html, /Local font build regression/);
  const media = path.join(root, "out/_next/static/media");
  const files = readdirSync(media).filter((name) => name.endsWith(".woff2"));
  assert.equal(files.length, 5, "both original families and all five selected weights are self-hosted");
  for (const file of files) assert.equal(readFileSync(path.join(media, file)).subarray(0, 4).toString(), "wOF2");
  const chunks = path.join(root, "out/_next/static/chunks");
  const css = readdirSync(chunks).filter((name) => name.endsWith(".css")).map((name) => readFileSync(path.join(chunks, name), "utf8")).join("\n");
  assert.match(css, /--font-sans/);
  assert.match(css, /--font-mono/);
  assert.doesNotMatch(css, /fonts\.(?:googleapis|gstatic)\.com/);
});
