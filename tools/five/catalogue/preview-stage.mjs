import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
export const previews = JSON.parse(
  readFileSync(new URL("./previews.json", import.meta.url), "utf8"),
);
export function addPreviews(allowed, data) {
  const byId = new Map(data.map((x) => [x.assetId, x]));
  const existing = new Map(allowed);
  const ids = new Set();
  for (const [index, file] of previews.entries()) {
    const x = byId.get(file.id);
    assert(x && !x.hiddenFromGallery && !x.live && !x.thumb && !x.full);
    assert(!ids.has(file.id));
    ids.add(file.id);
    const url = new URL(x.thumbnailUrl);
    assert.equal(url.origin, "https://woodhouse.loftwah.com");
    assert.match(file.ext, /^(jpg|png|webp)$/);
    assert(url.pathname.endsWith("." + file.ext));
    assert(
      Number.isSafeInteger(file.size) && file.size > 0 && file.size <= 1500000,
    );
    assert.equal(file.hashes.length, Math.ceil(file.size / 45000));
    assert([file.sha, ...file.hashes].every((h) => /^[0-9a-f]{64}$/.test(h)));
    const source = {
      length: file.hashes.length,
      last: file.size - (file.hashes.length - 1) * 45000,
      hashes: file.hashes,
    };
    const prior = existing.get(file.sha);
    if (prior) {
      assert(prior.previewSlots);
      assert.deepEqual(prior.hashes, file.hashes);
      assert.equal(prior.last, source.last);
      prior.previewSlots.push(index);
    } else {
      source.previewSlots = [index];
      existing.set(file.sha, source);
      allowed.push([file.sha, source]);
    }
  }
  assert.equal(ids.size, 3666);
  assert.equal(ids.size, data.filter((x) => !x.thumb).length);
}
