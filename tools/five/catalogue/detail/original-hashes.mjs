// Reconstruct full original digests from the three pinned public Woodhouse manifests.
// Originals already identified by Git object and size stay in objects.json.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const [catalogue, ...paths] = process.argv.slice(2);
const raw = readFileSync(catalogue);
assert.equal(
  createHash("sha256").update(raw).digest("hex"),
  "df1c8fc1835694d418cbf75ea0480842f0bd2ab6bb9040a6f476ed9d1d00a151",
);
const expected = new Set([
  "f4efdfe0c1231daa233a9aac6f97c6e1f66b3b6a",
  "cdb93df7d847df6604fdb96c933c93fcc096457c",
  "c0ec1f0929f4294e4899bdc7130211373541e08d",
]);
const sources = new Map();
for (const file of paths) {
  const bytes = readFileSync(file);
  assert(
    expected.delete(
      createHash("sha1")
        .update("blob " + bytes.length + "\0")
        .update(bytes)
        .digest("hex"),
    ),
    "Check the manifest revision",
  );
  for (const item of JSON.parse(bytes).artwork) {
    const hash = item.originalSha256 || item.sha256;
    if (sources.has(item.original))
      assert.equal(sources.get(item.original), hash);
    sources.set(item.original, hash);
  }
}
assert.equal(expected.size, 0);
const objects = JSON.parse(
  readFileSync(new URL("./objects.json", import.meta.url)),
);
const out = new Map();
for (const row of JSON.parse(raw)) {
  if (row.thumb || Object.hasOwn(objects, row.assetId)) continue;
  const url = new URL(row.original.url);
  assert.equal(url.origin, "https://woodhouse.loftwah.com");
  const digest = sources.get(url.pathname);
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert(
    url.pathname.endsWith(
      "-" + digest.slice(0, 16) + "." + url.pathname.split(".").pop(),
    ),
  );
  out.set(row.assetId, digest);
}
assert.equal(out.size, 2178);
process.stdout.write(JSON.stringify(Object.fromEntries(out), null, 1) + "\n");
