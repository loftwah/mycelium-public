import { DatabaseSync } from "node:sqlite";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const [backend, fixtures] = process.argv.slice(2);
const { detailPart } = await import(resolve(backend, "detail-store.mjs"));
const db = new DatabaseSync(":memory:");
const sql = {
  exec(q, ...args) {
    const rows = db.prepare(q).all(...args);
    return { toArray: () => rows };
  },
};
const actor = (role) => ({ actor: { kind: "member", memberId: role }, role });
const owner = actor("owner"),
  member = actor("member");
for (const asset of [
  "woodhouse-art-1326",
  "composer-media-studio",
  "share-edition-liferaft-recover-one-sticker",
]) {
  const id = "original/" + asset;
  const source = readFileSync(join(fixtures, asset + ".png"));
  const digest = createHash("sha256").update(source).digest("hex");
  const part = (index) => ({
    id,
    index,
    size: source.length,
    digest,
    bytes: source
      .subarray(index * 45000, (index + 1) * 45000)
      .toString("base64"),
  });
  const get = (id, index = 0) => detailPart(sql, member, false, { id, index });
  assert.equal((await detailPart(sql, member, true, part(0))).status, 403);
  const count = Math.ceil(source.length / 45000);
  for (let i = 0; i < count; i++) {
    assert.equal((await get(id)).status, 404);
    assert.equal((await detailPart(sql, owner, true, part(i))).status, 200);
  }
  assert.equal(
    (await get(asset)).status,
    404,
    "a stored original must not fill a preview slot",
  );
  const data = [];
  for (let i = 0; i < count; i++) {
    const p = await get(id, i);
    assert.equal(p.status, 200);
    assert.equal(p.digest, digest);
    data.push(Buffer.from(p.bytes, "base64"));
  }
  assert(source.equals(Buffer.concat(data)));
  console.log("PASS owner restore, member read and separate preview", asset);
}
db.close();
