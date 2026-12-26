import assert from "node:assert/strict";
import { test } from "node:test";
import { allRoutes, previewRoutes } from "./registry.ts";
import { localizedPath } from "./resolve.ts";

test("the editor route picker lists the registered pages of one language", async () => {
  const expected = allRoutes().map((route) => ({
    name: route.id,
    path: localizedPath("zh-CN", route.path),
  }));
  assert.deepEqual(await previewRoutes("zh-CN"), expected);
});
