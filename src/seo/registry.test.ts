import assert from "node:assert/strict";
import { test } from "node:test";
import { previewRoutes } from "./registry.ts";

test("the editor route picker lists the registered pages of one language", async () => {
  assert.deepEqual(await previewRoutes("zh-CN"), [{ name: "home", path: "/zh-CN/" }]);
});
