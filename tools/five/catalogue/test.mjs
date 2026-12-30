import { verifyDetails } from "./detail/images/test.mjs";
import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
const { archive } = await import(resolve(process.argv[2], "catalogue.mjs"));
const { sources, previewCount } = await import(
  resolve(process.argv[2], "allowed.mjs")
);
assert.equal([...sources.values()].filter((x) => !x.previewSlots).length, 279);
const slots = [...sources.values()]
  .flatMap((x) => x.previewSlots ?? [])
  .sort((a, b) => a - b);
assert.equal(previewCount, 3666);
assert.deepEqual(
  slots,
  Array.from({ length: 3666 }, (_, i) => i),
);
const db = new DatabaseSync(":memory:");
const sql = {
  exec(q, ...args) {
    const results = db.prepare(q).all(...args);
    return { toArray: () => results };
  },
};
const owner = { actor: { kind: "member", memberId: "a" }, role: "owner" };
const member = { actor: { kind: "member", memberId: "b" }, role: "member" };
const parts = [Buffer.alloc(45000, 23), Buffer.from("end")];
const sha = (x) => createHash("sha256").update(x).digest("hex");
const digest = sha(Buffer.concat(parts));
sources.set(digest, { length: 2, last: 3, hashes: parts.map(sha) });
const put = (index, u = owner, bytes = parts[index]?.toString("base64")) =>
  archive(sql, u, "installArchivePart", { digest, index, bytes });
const get = () => archive(sql, member, "archivePart", { digest, index: 0 });
const list = (u) => archive(sql, u, "archiveImages", {});
for (const who of [
  null,
  { ...owner, workflow: {} },
  { ...owner, role: "guest" },
  { ...owner, actor: { kind: "agent", memberId: "a" } },
]) {
  assert.equal((await list(who)).status, 403);
  assert.equal((await put(0, who)).status, 403);
}
assert.equal((await put(0, member)).status, 403);
assert.equal((await put(2)).status, 404);
assert.equal((await put(1, owner, "QUJD")).status, 400);
assert.equal((await put(1, owner, "")).status, 400);
assert.equal((await put(0)).status, 200);
assert.equal((await put(0)).status, 200);
assert.deepEqual((await list(member)).ready, []);
assert.equal((await get()).status, 404);
assert.equal((await put(1)).status, 200);
assert.deepEqual((await list(member)).ready, [digest]);
assert.equal((await get()).bytes, parts[0].toString("base64"));
db.exec("update share_archive_data_v1 set data=zeroblob(45000) where idx=0");
assert.equal((await get()).status, 404);
assert.equal((await put(0)).status, 200);
assert.equal((await get()).bytes, parts[0].toString("base64"));
// Completed previews should not inflate the list of installed originals.
const paired = process.argv[3] === "paired";
const thumbnail = (caller = member) =>
  archive(sql, caller, "boardPreview", { digest, index: 0 });
assert.equal((await thumbnail()).status, 404);
const proof = sources.get(digest);
proof.previewSlots = [0, previewCount - 1];
if (paired) {
  assert.equal((await thumbnail()).bytes, parts[0].toString("base64"));
  assert.equal((await thumbnail({ ...owner, workflow: {} })).status, 403);
  assert.equal(
    (await thumbnail({ ...owner, actor: { kind: "agent" } })).status,
    403,
  );
}
assert.deepEqual((await list(member)).ready, []);
assert.equal(
  (await list(member)).previews,
  "1" + "0".repeat(previewCount - 2) + "1",
);
db.exec("delete from share_archive_data_v1 where idx=0");
assert.equal((await thumbnail()).status, 404);
assert.equal((await list(member)).previews, "0".repeat(previewCount));
assert.equal((await get()).status, 404);
assert.equal((await put(0)).status, 200);
assert.equal((await get()).bytes, parts[0].toString("base64"));
sources.delete(digest);
assert.equal((await thumbnail()).status, 404);
assert.equal((await list(member)).previews, "0".repeat(previewCount));
assert.equal((await get()).status, 404);
assert.equal((await put(1)).status, 404);
await verifyDetails(process.argv[2],sql,owner,member);
db.close();
console.log(
  "PASS roles, invalid chunks, partial, repeat, corruption, recovery",
);
