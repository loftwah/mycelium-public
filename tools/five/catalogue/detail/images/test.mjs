import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
export async function verifyDetails(path, sql, owner, member) {
  const { detailKeys } = await import(resolve(path, "detail-keys.mjs"));
  const { detailPart } = await import(resolve(path, "detail-store.mjs"));
  assert.equal(detailKeys.size, 7332);
  const originals = [...detailKeys].filter(([id]) =>
    id.startsWith("original/"),
  );
  assert.equal(originals.length, 3666);
  assert.equal(
    originals.filter(([, ref]) => typeof ref === "string" && ref.length === 64)
      .length,
    2178,
  );
  for (const [id] of originals) assert(detailKeys.has(id.slice(9)));
  const sha = (b) => createHash("sha256").update(b).digest("hex");
  const input = Buffer.alloc(92003, 29);
  const digest = sha(input);
  const git = createHash("sha1")
    .update("blob " + input.length + "\0")
    .update(input)
    .digest("hex");
  for (const ref of [[input.length, git], digest, digest.slice(0, 16)]) {
    const id = Array.isArray(ref)
      ? "git-test"
      : ref === digest
        ? "original/fixture"
        : "preview-test";
    detailKeys.set(id, ref);
    const read = (index = 0, user = member) =>
      detailPart(sql, user, false, { id, index });
    const write = (index, user = owner, bytes = input) =>
      detailPart(sql, user, true, {
        id,
        index,
        digest,
        size: input.length,
        bytes: bytes
          .subarray(index * 45000, index * 45000 + 45000)
          .toString("base64"),
      });
    for (const caller of [
      { ...owner, workflow: {} },
      { ...owner, actor: { kind: "agent" } },
      { ...member, role: "guest" },
    ]) {
      assert.equal((await read(0, caller)).status, 403);
      assert.equal((await write(0, caller)).status, 403);
    }
    assert.equal((await write(0, member)).status, 403);
    assert.equal((await write(2)).status, 409);
    const wrong = Buffer.from(input);
    wrong[0] ^= 1;
    assert.equal((await write(0, owner, wrong)).status, 200);
    assert.equal((await read()).status, 404);
    assert.equal((await write(2)).status, 409);
    await write(1);
    assert.equal((await write(2)).status, 400);
    assert.equal((await read()).status, 404);
    for (const index of [0, 0, 1, 2])
      assert.equal((await write(index)).status, 200);
    for (const index of [0, 1, 2]) {
      const part = await read(index);
      assert.equal(part.status, 200);
      assert.equal(part.digest, digest);
      assert.deepEqual(
        Buffer.from(part.bytes, "base64"),
        input.subarray(index * 45000, index * 45000 + 45000),
      );
    }
    detailKeys.set(id, "a".repeat(16));
    assert.equal((await read()).status, 404);
    detailKeys.delete(id);
    assert.equal((await read()).status, 404);
  }
  console.log(
    "PASS 3666 public preview keys and 3666 original keys, owner only, partial and damaged writes, retry, member reads, revision change and removal",
  );
}
