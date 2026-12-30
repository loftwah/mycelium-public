import assert from "node:assert/strict";
import { mergeLibrary } from "./library-merge.mjs";
const builtin = (label) => ({
  id: "ldraw-workflow-graph",
  name: "Graph",
  created: 1761350400000,
  status: "published",
  elements: [
    {
      id: "node-a",
      type: "rectangle",
      x: 0,
      y: 12,
      seed: 44,
      updated: 10,
      versionNonce: 4,
      boundElements: [{ id: label, type: "text" }],
    },
    { id: label, type: "text", containerId: "node-a", text: "Start" },
  ],
});
const stock = builtin("first");
const regenerated = builtin("other");
Object.assign(regenerated.elements[0], {
  seed: 303,
  updated: 410,
  versionNonce: 19,
});
const fresh = (items, item) =>
  !items.some(
    (x) =>
      x.elements.length === item.elements.length &&
      x.elements.every(
        (e, i) =>
          e.id === item.elements[i].id &&
          e.versionNonce === item.elements[i].versionNonce,
      ),
  );
assert.deepEqual(mergeLibrary([stock], [regenerated], fresh), [stock]);
assert.deepEqual(mergeLibrary([], [stock, regenerated], fresh), [stock]);
for (const edit of [
  (x) => x.elements[0].x++,
  (x) => (x.elements[1].text = "Finish"),
  (x) => (x.elements[0].boundElements[0].id = "changed"),
  (x) => (x.elements[1].containerId = "node-b"),
  (x) => (x.name = "Personal graph"),
]) {
  const copy = structuredClone(stock);
  edit(copy);
  assert.deepEqual(mergeLibrary([stock], [copy], fresh), [copy, stock]);
}
const custom = { ...regenerated, status: "unpublished", id: "custom" };
assert.deepEqual(mergeLibrary([stock], [custom], fresh), [custom, stock]);
assert.deepEqual(mergeLibrary([custom, stock], [custom], fresh), [
  custom,
  stock,
]);
console.log(
  "Verified regenerated captions, repeated imports, personal items, edits and bindings",
);
