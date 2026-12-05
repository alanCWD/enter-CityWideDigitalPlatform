import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { assertMeasurementRootLayouts } from "./helpers/measurement-layouts.mjs";

const contentLayout = `import { GoogleAnalyticsHead } from "@/components/measurement/google-analytics-head";
import { GoogleAnalytics } from "@/components/measurement/google-analytics";
import { EnterAnalytics } from "@/enter/analytics";
export default function Layout({ children }) {
  return <html><head><GoogleAnalyticsHead /></head><body>{children}<GoogleAnalytics /><EnterAnalytics /></body></html>;
}`;
const entryLayout = contentLayout.replace("<EnterAnalytics />", "");
const page = "export default function Page() { return <main>Existing URL</main>; }";

async function fixture(t, files) {
  const root = await mkdtemp(path.join(os.tmpdir(), "ga4-layout-roots-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const [file, source] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), source);
  }
  return root;
}

test("unprefixed migration checks its single root, not retired language layouts or private source", async (t) => {
  const root = await fixture(t, {
    "src/app/layout.tsx": contentLayout,
    "src/app/page.tsx": page,
    "src/app/dashboard/layout.tsx": "export default function Layout({ children }) { return <section>{children}</section>; }",
    "src/app/dashboard/page.tsx": page,
    "src/app/_inactive/layout.tsx": "retired source",
    "src/app/_inactive/page.tsx": page,
    "src/retired-app/[lang]/layout.tsx": "retired source",
  });
  assert.deepEqual(await assertMeasurementRootLayouts(root), ["src/app/layout.tsx"]);
});

test("route-group and dynamic roots keep separate GA4 installations and the language-entry exception", async (t) => {
  const root = await fixture(t, {
    "src/app/(entry)/layout.tsx": entryLayout,
    "src/app/(entry)/page.tsx": page,
    "src/app/[lang]/layout.tsx": contentLayout,
    "src/app/[lang]/about/page.tsx": page,
    "src/app/orphan/layout.tsx": "colocated source without a route",
  });
  assert.deepEqual(await assertMeasurementRootLayouts(root), ["src/app/(entry)/layout.tsx", "src/app/[lang]/layout.tsx"]);
});

test("root app wins over src/app and default JavaScript/JSX route extensions work", async (t) => {
  const root = await fixture(t, {
    "app/layout.js": contentLayout,
    "app/page.jsx": page,
    "src/app/layout.tsx": "unused source app",
    "src/app/page.tsx": page,
  });
  assert.deepEqual(await assertMeasurementRootLayouts(root), ["app/layout.js"]);
  const ordinary = await fixture(t, { "src/app/dashboard/layout.jsx": contentLayout, "src/app/dashboard/page.jsx": page });
  assert.deepEqual(await assertMeasurementRootLayouts(ordinary), ["src/app/dashboard/layout.jsx"]);
});

for (const component of ["GoogleAnalyticsHead", "GoogleAnalytics"]) {
  test(`a routed root missing ${component} still fails`, async (t) => {
    const root = await fixture(t, {
      "src/app/(home)/layout.tsx": contentLayout,
      "src/app/(home)/page.tsx": page,
      "src/app/inactive/layout.tsx": contentLayout.replace(`<${component} />`, ""),
      "src/app/inactive/page.tsx": page,
    });
    await assert.rejects(assertMeasurementRootLayouts(root), new RegExp(`inactive.*${component}`));
  });
}

test("removing EnterAnalytics from every active application root fails", async (t) => {
  const root = await fixture(t, {
    "src/app/(entry)/layout.tsx": entryLayout,
    "src/app/(entry)/page.tsx": page,
    "src/app/[lang]/layout.tsx": entryLayout,
    "src/app/[lang]/page.tsx": page,
    "src/retired-app/layout.tsx": contentLayout,
  });
  await assert.rejects(assertMeasurementRootLayouts(root), /retain EnterAnalytics/);
});

test("an orphan not-found boundary cannot hide missing EnterAnalytics in the actual page roots", async (t) => {
  const root = await fixture(t, {
    "src/app/(entry)/layout.tsx": entryLayout,
    "src/app/(entry)/page.tsx": page,
    "src/app/unused/layout.tsx": contentLayout,
    "src/app/unused/not-found.tsx": "export default function NotFound() { return <main>Not found</main>; }",
  });
  await assert.rejects(assertMeasurementRootLayouts(root), /retain EnterAnalytics/);
});

test("an application without a routed root cannot silently skip installation assertions", async (t) => {
  const noLayout = await fixture(t, { "src/app/page.tsx": page });
  await assert.rejects(assertMeasurementRootLayouts(noLayout), /no root layout/);
  const noRoute = await fixture(t, { "src/app/layout.tsx": contentLayout });
  await assert.rejects(assertMeasurementRootLayouts(noRoute), /No active Next/);
});
