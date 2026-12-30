import assert from "node:assert/strict";
import { upload, lookup } from "../postcard-client.mjs";
export async function receipts(db, call, send, visitor, member, agent) {
  db.exec("SAVEPOINT receipt");
  try {
    const raw = (user) => async (name, p) => {
      const reply = await call(name, p, user);
      assert.equal(reply.status, 200, reply.error);
      return JSON.parse(reply.data);
    };
    const guest = raw(visitor),
      owner = raw(member),
      handle = send.handle;
    const operationId = crypto.randomUUID(),
      request = { ...send, operationId };
    assert.equal(await lookup(guest, handle, operationId), null);
    const [a, b] = await Promise.all([
      guest("submitPostcard", request),
      guest("submitPostcard", request),
    ]);
    assert.deepEqual(a, b);
    assert.equal((await lookup(guest, handle, operationId)).id, a.id);
    assert.equal(await lookup(owner, handle, operationId), null);
    assert.equal(await lookup(guest, "other", operationId), null);
    assert.equal(
      (await call("postcardReceipt", { handle, operationId }, agent)).status,
      403,
    );
    for (const change of [
      { author: "Else" },
      { caption: "Different" },
      { png: "" },
    ]) {
      assert.equal(
        (await call("submitPostcard", { ...request, ...change }, visitor))
          .status,
        409,
      );
    }
    const count = () =>
      db.prepare("SELECT COUNT(*) AS n FROM lk_postcards").get().n;
    assert.equal(count(), 1);
    assert.equal(
      (
        await call(
          "reviewPostcard",
          { id: a.id, revision: 1, action: "delete" },
          member,
        )
      ).status,
      200,
    );
    assert.deepEqual(await guest("submitPostcard", request), a);
    assert.equal(count(), 1);
    const { png, ...payload } = send;
    const submit = (fn) =>
      upload(
        fn,
        payload,
        null,
        new AbortController().signal,
        () => {},
        () => {},
      );
    let writes = 0;
    const lost = async (name, input) => {
      const result = await guest(name, input);
      if (name === "submitPostcard") {
        writes++;
        throw Error("Lost write response");
      }
      return result;
    };
    const result = await submit(lost);
    assert.equal(writes, 1);
    assert.deepEqual(result, await lookup(guest, handle, result.operationId));
    let ref;
    await assert.rejects(
      submit(async (name, input) => {
        if (name === "postcardReceipt") throw Error("Disconnected");
        return lost(name, input);
      }),
      (err) => {
        ref = err.operationId;
        return Boolean(ref && err.friendly.includes(ref));
      },
    );
    assert.equal(writes, 2);
    assert.equal(count(), 3);
    assert.equal((await lookup(guest, handle, ref)).operationId, ref);
    assert.equal(await lookup(owner, handle, ref), null);
    const replay = await upload(
      guest,
      { ...payload, operationId: ref },
      null,
      new AbortController().signal,
      () => {},
      () => {},
    );
    assert.equal(replay.operationId, ref);
    assert.equal(count(), 3);
    console.log(
      "PASS concurrent send, receipt ownership, changed content, deletion, lost reply and later reconciliation",
    );
  } finally {
    db.exec("ROLLBACK TO receipt; RELEASE receipt");
  }
}
