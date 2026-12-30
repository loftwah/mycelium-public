import { chromium, installations, open } from "./trial-host.mjs";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { previews } from "../catalogue/preview-stage.mjs";

const target = JSON.parse(
  readFileSync(new URL("./recovery.json", import.meta.url)),
).Share;
const share = (await installations()).find(
  (r) => r.installationId === "maestro-share",
);
assert.equal(share.appId, target.appId);
assert.equal(share.release.artifact.artifactDigest, target.digest);
const b = await chromium.launch();
try {
  const { f } = await open(b, share.installationId, share.release.releaseId);
  await f.waitForFunction(() => typeof window.callShare === "function");
  const call = (method, input) =>
    f.evaluate(([m, p]) => window.callShare(m, p), [method, input]);
  const state = await call("archiveImages", {});
  assert.equal(state.status, 200);
  assert.equal(state.previews.length, previews.length);
  const missing = previews.filter((_, i) => state.previews[i] !== "1");
  assert.equal(
    missing.length,
    0,
    "Missing " +
      missing.length +
      " previews including " +
      missing
        .slice(0, 3)
        .map((p) => p.id)
        .join(", "),
  );
  let next = 0,
    verified = 0,
    parts = 0,
    bytes = 0;
  async function check() {
    while (next < previews.length) {
      const row = previews[next++];
      const digest = createHash("sha256");
      let length = 0;
      for (const [index, sha] of row.hashes.entries()) {
        const r = await call("archivePart", { digest: row.sha, index });
        assert.equal(r.status, 200, row.id + " part " + index);
        const data = Buffer.from(r.bytes, "base64");
        assert.equal(createHash("sha256").update(data).digest("hex"), sha);
        digest.update(data);
        length += data.length;
        parts++;
      }
      assert.equal(length, row.size);
      assert.equal(digest.digest("hex"), row.sha, row.id);
      bytes += length;
      if (++verified % 250 === 0) console.log(verified, "verified");
    }
  }
  await Promise.all([check(), check(), check()]);
  assert.equal(verified, previews.length);
  console.log({ verified, parts, bytes });
} finally {
  await b.close();
}
