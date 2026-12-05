import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const template = fileURLToPath(new URL("../../", import.meta.url));

// Use the same registry, metadata and sitemap modules that generated sites ship.
test("the pinned Next export serves optional catch-all paths with matching canonicals and sitemap entries", { timeout: 120_000 }, (t) => {
  const scratch = path.join(template, ".test-runtime");
  mkdirSync(scratch, { recursive: true });
  const root = mkdtempSync(path.join(scratch, "catch-all-build-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const copy = (name) => cpSync(path.join(template, name), path.join(root, name), { recursive: true });
  const write = (name, text) => {
    const file = path.join(root, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text);
  };
  for (const name of ["tsconfig.json", "i18n.config.json", "seo.config.json", "enter/lib", "src/seo", "src/i18n/util.ts", "src/app/sitemap.ts"]) copy(name);
  symlinkSync(path.join(template, "node_modules"), path.join(root, "node_modules"), "dir");
  write("package.json", '{"name":"catch-all-regression","private":true,"type":"module"}');
  write("next.config.mjs", `export default ${JSON.stringify({ output: "export", trailingSlash: true, turbopack: { root: template }, experimental: { cpus: 1 } })};\n`);
  write("src/app/layout.tsx", 'export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="en"><body>{children}</body></html>; }\n');
  write("src/seo/routes.ts", `import type { RouteDefinition } from "./types.ts";
export const routes = [{ id: "docs", path: "/docs/[[...slug]]", entries: () => [{ params: {} }, { params: { slug: "guide/start" } }] }] satisfies RouteDefinition[];
`);
  write("src/app/docs/[[...slug]]/page.tsx", `import { buildPageMetadata } from "@/seo/metadata";
import { staticParamsFor } from "@/seo/registry";
export const dynamicParams = false;
export const generateStaticParams = () => staticParamsFor("docs");
type Props = { params: Promise<{ slug?: string[] }> };
export async function generateMetadata({ params }: Props) { return buildPageMetadata({ routeId: "docs", lang: "en", params: await params }); }
export default async function Page({ params }: Props) { return <h1>{(await params).slug?.join("/") || "Docs"}</h1>; }
`);
  const env = { PATH: process.env.PATH, HOME: root, TMPDIR: root, NEXT_TELEMETRY_DISABLED: "1", ENTER_SITE_ENV: "production", ENTER_SITE_ORIGIN: "https://docs.example" };
  const result = spawnSync(process.execPath, [require.resolve("next/dist/bin/next"), "build", "--turbopack"], { cwd: root, env, encoding: "utf8", timeout: 90_000, maxBuffer: 4 * 1024 * 1024 });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const sitemap = readFileSync(path.join(root, "out/sitemap.xml"), "utf8");
  for (const [route, title] of [["docs", "Docs"], ["docs/guide/start", "guide/start"]]) {
    const html = readFileSync(path.join(root, "out", route, "index.html"), "utf8");
    const url = `https://docs.example/${route}/`;
    assert(html.includes(`<h1>${title}</h1>`));
    assert(html.includes(`<link rel="canonical" href="${url}"`));
    assert(sitemap.includes(`<loc>${url}</loc>`));
  }
});
