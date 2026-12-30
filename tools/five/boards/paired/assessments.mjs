// Compare the frozen gallery to the original public Share detail logic.
// Use an approved App Composer checkout and the five-client build input.
import { buildSync } from "../../legacy/node_modules/esbuild/lib/main.js";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const [source, input, mode] = process.argv.slice(2);
process.env.ORIGINALS = resolve(input);
process.env.APP_COMPOSER = resolve(source);
const { compile } = await import("../../share/build.cjs");
const { data } = await compile(
  "production",
  fileURLToPath(new URL("../../live/wall.js", import.meta.url)),
);
const { outputFiles } = buildSync({
  stdin: {
    contents:
      'export {socialReview} from "./decision-intelligence.ts";export {artworkRevision} from "./share-catalogue-asset.ts"',
    resolveDir: resolve(source, "src/lib"),
  },
  bundle: true,
  format: "esm",
  platform: "browser",
  write: false,
});
const { socialReview, artworkRevision } = await import(
  "data:text/javascript;base64," +
    Buffer.from(outputFiles[0].contents).toString("base64")
);
const labels = [],
  rows = {};
const label = (value) => {
  assert.equal(typeof value, "string");
  if (!labels.includes(value)) labels.push(value);
  return labels.indexOf(value);
};
for (const item of data) {
  const revision = await artworkRevision(item);
  assert.equal(revision, item.revision);
  const r = await socialReview(item.assetId, revision, item.thumbnailUrl, item);
  if (!r) continue;
  assert(!rows[item.record]);
  rows[item.record] = [
    r.score,
    label(r.placement),
    label(r.fix),
    label(r.reviewedAt),
    label(r.rubric),
  ];
}
// Revisions and thumbnail changes invalidate the source assessment. A row
// with edited display metadata must not inherit the old review either.
const reviewed = data.find((item) => Object.hasOwn(rows, item.record));
assert(reviewed);
const { record, ...original } = reviewed;
const digest = (row) =>
  createHash("sha256").update(JSON.stringify(row)).digest("hex");
assert.equal(record, digest(original));
for (const edit of [
  { revision: "0".repeat(64) },
  { thumbnailUrl: original.thumbnailUrl + "?changed" },
  { title: original.title + " (changed)" },
]) {
  const changed = { ...original, ...edit };
  assert(!Object.hasOwn(rows, digest(changed)));
}
for (const item of data) {
  const { record, ...original } = item;
  assert.equal(record, digest(original));
}
const snapshot = new URL("./assessments.json", import.meta.url);
const out =
  JSON.stringify({ labels, rows }, null, 1).replace(
    /\[\s+([\d.]+),\s+(\d+),\s+(\d+),\s+(\d+),\s+(\d+)\s+\]/g,
    "[$1,$2,$3,$4,$5]",
  ) + "\n";
if (mode === "--write") writeFileSync(snapshot, out);
assert.equal(readFileSync(snapshot, "utf8"), out);
console.log(data.length, Object.keys(rows).length, "saved assessments");
