// Compare the independently rebuilt projects to the last verified recovery set.
// Compare Git objects, not the compression of a particular transport bundle.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (dir) => JSON.parse(readFileSync(join(dir, "verified.json")));
const root = process.argv[2];
const expected = JSON.parse(
  readFileSync(join(import.meta.dirname, "recovery.json")),
);
const single = read(join(root, "standard"));
const pair = read(join(root, "standard-paired"));
assert.deepEqual(Object.keys(pair).sort(), ["Share", "Spin"]);
assert.deepEqual(Object.keys(single).sort(), [
  "LDraw",
  "Linkarooie",
  "Paperwork",
  "Share",
  "Spin",
]);
for (const [name, actual] of Object.entries({ ...single, ...pair })) {
  for (const key of [
    "appId",
    "projectCommit",
    "digest",
    "artifacts",
    "capturedRevision",
  ]) {
    assert.equal(actual[key], expected[name][key], name + " " + key);
  }
  console.log(name, actual.projectCommit, actual.digest);
}
