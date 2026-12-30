import assert from "node:assert/strict";
export async function capacity(db, call, send, visitor, get, member) {
  db.exec("SAVEPOINT capacity");
  try {
    const submit = async () => call("submitPostcard", send, visitor);
    for (let i = 0; i < 16; i++)
      assert.equal((await submit()).status, 200, "member postcard " + (i + 1));
    assert.equal((await get()).state, "full");
    assert.equal((await get()).invite, "");
    const other = { ...visitor, actor: { kind: "member", memberId: "second" } };
    assert.equal((await call("submitPostcard", send, other)).status, 409);
    assert.equal((await submit()).status, 409);
    const { item } = await get(true, member);
    assert.equal(
      (
        await call("reviewPostcard", {
          id: item.id,
          action: "approve",
          revision: 1,
        })
      ).status,
      200,
    );
    assert.equal((await get()).state, "open");
    assert.equal((await submit()).status, 200);
    db.exec("UPDATE lk_postcards SET state='approved'");
    for (let i = 17; i < 199; i++) {
      assert.equal((await submit()).status, 200);
      db.exec("UPDATE lk_postcards SET state='approved' WHERE state='pending'");
    }
    assert.equal((await get()).state, "open");
    assert.equal((await submit()).status, 200);
    assert.equal((await get()).state, "full");
    assert.equal((await submit()).status, 409);
    assert.equal(
      db.prepare("SELECT COUNT(*) n FROM lk_postcards").get().n,
      200,
    );
    const last = (await get(true, member)).item;
    assert.equal(
      (
        await call("reviewPostcard", {
          id: last.id,
          action: "delete",
          revision: last.revision,
        })
      ).status,
      200,
    );
    assert.equal((await get()).state, "open");
    assert.equal((await submit()).status, 200);
    assert.equal((await get()).state, "full");
    assert.equal((await submit()).status, 409);
    assert.equal(
      db
        .prepare(
          "SELECT count(*) AS n FROM lk_postcards WHERE state!='deleted'",
        )
        .get().n,
      200,
    );
    console.log("PASS deleting one stored postcard frees exactly one place");
    console.log(
      "PASS Guestbook member limits, stale submission and review reopening",
    );
  } finally {
    db.exec("ROLLBACK TO capacity; RELEASE capacity");
  }
}
