import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
const { curate } = await import(resolve(process.argv[2], "curation.mjs"));
const { archiveRevisions: archive } = await import(
  resolve(process.argv[2], "archive-revisions.mjs")
);
const db = new DatabaseSync(":memory:");
const sql = {
  exec(q, ...args) {
    const result = db.prepare(q).all(...args);
    return { toArray: () => result };
  },
};
const owner = {
    actor: { kind: "member", memberId: "owner-id" },
    role: "owner",
  },
  member = { actor: { kind: "member", memberId: "member-id" }, role: "member" };
const read = (who = member, query = {}) =>
  curate(sql, who, archive, false, query);
const save = (item, who = owner) =>
  curate(sql, who, archive, true, item).status;
const examples = [...archive]
  .slice(0, 26)
  .map(([id, revision]) => ({
    id,
    revision,
    featured: true,
    tags: [" Blue ", "blue"],
    previous: null,
  }));
const item = examples[0];
for (const caller of [
  null,
  { ...owner, role: "guest" },
  { ...owner, workflow: {} },
  { ...owner, actor: { kind: "agent", memberId: "owner-id" } },
]) {
  assert.equal(read(caller).status, 403);
  assert.equal(save(item, caller), 403);
}
assert.equal(save(item, member), 403);
assert.equal(read().owner, false);
assert.equal(read(owner).owner, true);
assert.equal(save({ ...item, tags: ["*"] }), 400);
assert.equal(save({ ...item, tags: ["a".repeat(49)] }), 400);
assert.equal(save({ ...item, tags: Array(13).fill("x") }), 400);
assert.equal(save({ ...item, id: "live-fiction" }), 404);
assert.equal(save({ ...item, revision: "0".repeat(64) }), 404);
for (const example of examples) assert.equal(save(example), 200);
assert.equal(save(item), 409);
const { version, after, items } = read();
assert.equal(items.length, 24);
assert.deepEqual(items[0].tags, ["blue"]);
assert.equal(read(member, { version, after }).items.length, 2);
const change = {
  ...item,
  previous: { featured: true, tags: ["blue"] },
  tags: ["sky"],
};
assert.equal(save(change), 200);
assert.equal(save(change), 409);
assert.equal(read(member, { version, after }).status, 409);
archive.delete(item.id);
const all = (who) => {
  const page = read(who);
  return [
    ...page.items,
    ...read(who, { after: page.after, version: page.version }).items,
  ];
};
assert.equal(all(member).length, 25);
assert.equal(all(owner).length, 26);
assert.equal(save(change), 404);
const drop = {
  ...change,
  previous: { featured: true, tags: ["sky"] },
  tags: [],
  featured: false,
};
assert.equal(save(drop, member), 403);
assert.equal(save(drop), 200);
assert.equal(save(drop), 409);
assert.equal(all(owner).length, 25);
db.close();
console.log(
  "PASS owner authority, pagination, stale edits, tag validation, withdrawal and removal",
);
