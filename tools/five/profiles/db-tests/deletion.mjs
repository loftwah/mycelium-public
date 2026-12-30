import assert from "node:assert/strict";

export async function deletion(db, call, send, visitor, get, member) {
  for (const actions of [
    [],
    ["approve"],
    ["approve", "feature"],
    ["reject"],
    ["approve", "withdraw"],
    ["approve", "feature", "withdraw"],
  ]) {
    db.exec("SAVEPOINT deletion");
    try {
      assert.equal((await call("submitPostcard", send, visitor)).status, 200);
      const {
        item: { id },
      } = await get(true, member);
      let revision = 1;
      const act = (action, user = member, rev = revision) =>
        call("reviewPostcard", { id, revision: rev, action }, user);
      for (const action of actions) {
        assert.equal((await act(action)).status, 200);
        revision++;
      }
      db.exec("SAVEPOINT hidden");
      try {
        assert.equal((await call("hideProfile", { version: 2 })).version, 3);
        assert.equal((await act("delete")).status, 404);
      } finally {
        db.exec("ROLLBACK TO hidden; RELEASE hidden");
      }
      const previous = (await get(true, member)).item;
      assert.equal((await act("delete", visitor)).status, 404);
      assert.equal((await act("delete", member, revision + 1)).status, 409);
      assert.deepEqual((await get(true, member)).item, previous);
      if (previous.state === "featured")
        assert.equal((await get()).item.caption, send.caption);
      assert.equal((await act("delete")).status, 200);
      assert.equal((await get()).item, undefined);
      assert.equal((await get(true, member)).item, undefined);
      const row = db.prepare("SELECT * FROM lk_postcards WHERE id=?").get(id);
      assert.equal(row.state, "deleted");
      assert.equal(row.png, "");
      assert.equal(row.revision, revision + 1);
      assert.equal(JSON.parse(row.history).at(-1)[0], "deleted");
      for (const review of [true, false]) {
        for (const rev of [revision, revision + 1])
          assert.equal(
            (
              await call(
                "postcardPhoto",
                { id, revision: rev, index: 0, review },
                review ? member : visitor,
              )
            ).status,
            404,
          );
      }
      assert.equal((await act("delete")).status, 404);
      assert.equal((await act("approve", member, revision + 1)).status, 404);
      assert.equal((await act("feature", member, revision + 1)).status, 404);
    } finally {
      db.exec("ROLLBACK TO deletion; RELEASE deletion");
    }
  }
  console.log(
    "PASS delete from six review paths, private history, stale and cross-member denial, image revocation",
  );
}
