import { DatabaseSync } from "node:sqlite";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
const { execute } = await import(
  join(resolve(process.argv[2]), "database.mjs")
);
const db = new DatabaseSync(":memory:");
const sql = {
  exec(q, ...args) {
    const results = db.prepare(q).all(...args);
    return { toArray: () => results };
  },
};
const member = (memberId, role = "member") => ({
  actor: { kind: "member", memberId },
  role,
});
const a = member("a"),
  b = member("b", "owner");
const load = (user) => execute(sql, user, "loadReviews", {});
const add = (user, version, ...boards) =>
  execute(sql, user, "addReviews", { version, boards });
const remove = (user, version, board) =>
  execute(sql, user, "removeReview", { version, board });
const ids = ["fast-food", "torquay"].map((x) => "composer-spin-arcade-" + x);
const board = {
  ids,
  name: "Night shift",
  choice: ids[0],
  note: "Keep the illustration",
};
for (const u of [
  { ...a, workflow: {} },
  member("a", "guest"),
  { actor: { kind: "agent" } },
  { actor: { kind: "team-key" } },
]) {
  for (const op of [load(u), add(u, 0, board), remove(u, 0, board)])
    assert.equal((await op).status, 403);
}
const empty = await load(a);
assert.deepEqual(empty, { status: 200, boards: [], version: 0 });
assert.deepEqual(await add(a, 0, board, board), {
  status: 200,
  boards: [board],
  version: 1,
});
assert.deepEqual(await load(b), empty);
assert.equal((await add(a, 1, board)).version, 1);
assert.equal((await remove(a, 0, board)).status, 409);
assert.equal((await add(a, 0, board)).status, 409);
for (const extra of [
  { name: " " },
  { note: "\u202e" },
  { note: "a".repeat(501) },
  { choice: "missing" },
  { ids: [ids[0], ids[0]] },
  { ids: ["unlisted"], choice: "" },
  { ids: ["live-private"], choice: "" },
]) {
  assert.equal(
    (await add(a, 1, { ...board, name: "valid" }, { ...board, ...extra }))
      .status,
    400,
  );
  assert.deepEqual((await load(a)).boards, [board]);
}
const others = Array.from({ length: 23 }, (_, i) => ({
  ...board,
  name: "Choice " + i,
  note: "🎹".repeat(250),
}));
assert.equal((await add(a, 1, ...others)).boards.length, 24);
assert.equal((await add(a, 2, { ...board, name: "25" })).status, 400);
assert.equal((await remove(a, 2, board)).boards.length, 23);
assert.equal((await remove(a, 3, board)).status, 409);
assert.deepEqual(await load(b), empty);
console.log(
  "PASS two members, agent denial, workflow denial, no partial import, conflicts, 24 lists and exact removal",
);
