import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { annotate } = require("../dev/source-annotate.cjs");

const file = "/workspace/project/src/app/[lang]/page.tsx";

test("adds the visual-editor attributes the preview reads", () => {
  const source = `export default function Page() {\n  return (\n    <section className="a">\n      <Button<string> variant="x" />\n    </section>\n  );\n}\n`;
  const { code, map } = annotate(source, file);
  assert.match(code, /<section data-source-location=\{"src\/app\/\[lang\]\/page\.tsx:3:5"\}/);
  assert.match(code, /<Button<string> data-source-location=\{"src\/app\/\[lang\]\/page\.tsx:4:7"\}/);
  assert.match(code, /data-real-file=\{"src\/app\/\[lang\]\/page\.tsx"\}/);
  const stack = JSON.parse(JSON.parse(code.match(/data-source-stack=\{("(?:[^"\\]|\\.)*")\}/)[1]));
  assert.equal(stack.fileName, "src/app/[lang]/page.tsx");
  assert.equal(stack.lineNumber, 3);
  assert.equal(stack.parentElement, null);
  assert.deepEqual(stack.attributes.map((a) => a.name), ["className"]);
  assert.equal(code.split("\n").length, source.split("\n").length);
  assert.equal(map.sources.length, 1);
});

test("skips document tags, fragments and react-three-fiber elements", () => {
  const source = `import { OrbitControls } from "@react-three/drei";\nexport const A = () => (<html><head><title>x</title></head><body><><mesh /><OrbitControls /><p>t</p></></body></html>);\n`;
  const { code } = annotate(source, file);
  assert.doesNotMatch(code, /<html data-source/);
  assert.doesNotMatch(code, /<title data-source/);
  assert.doesNotMatch(code, /<mesh data-source/);
  assert.doesNotMatch(code, /<OrbitControls data-source/);
  assert.match(code, /<body data-source-location/);
  assert.match(code, /<p data-source-location/);
});

test("is idempotent and leaves unparsable or JSX-free modules alone", () => {
  const once = annotate(`const A = () => <div />;\n`, file).code;
  assert.equal(annotate(once, file), null);
  assert.equal(annotate(`const a = 1 < 2;\n`, file), null);
  assert.equal(annotate(`const A = () => <div>;\n`, file), null);
});
