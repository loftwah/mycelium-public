import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { memberWheel } from "./member.mjs";
const db = new DatabaseSync(":memory:");
const sql = {
  exec(q, ...args) {
    const values = db.prepare(q).all(...args);
    return { toArray: () => values };
  },
};
const a = { actor: { kind: "member", memberId: "a" }, role: "owner" },
  b = { actor: { kind: "member", memberId: "b" }, role: "member" };
const draft = {
  format: "maestro.spin-draft/1",
  wheel: {
    preset: "custom",
    bestOf: "3",
    question: "Friday",
    choices: Array.from({ length: 160 }, (_, i) => ({
      label: "日".repeat(56),
      enabled: i % 2 === 0,
    })),
  },
  preferences: null,
  area: null,
};
const record = JSON.stringify(draft);
const run = (who, method, input = {}) => memberWheel(sql, who, method, input);
const list = (who) => run(who, "myWheels").items;
const write = (who, where = {}) => run(who, "storeWheel", { record, ...where });
for (const who of [
  null,
  { ...a, workflow: {} },
  { ...a, role: "guest" },
  { ...a, actor: { kind: "agent", memberId: "a" } },
]) {
  for (const m of ["myWheels", "storeWheel", "openWheel", "removeWheel"])
    assert.equal(run(who, m).status, 403);
}
for (const data of [
  null,
  {},
  { ...draft, extra: "raw" },
  { ...draft, preferences: { token: 42 } },
  {
    ...draft,
    wheel: { ...draft.wheel, choices: [...draft.wheel.choices, {}] },
  },
])
  assert.equal(write(a, { record: JSON.stringify(data) }).status, 400);
assert.deepEqual(list(a), []);
const first = write(a);
assert.equal(first.status, 200);
const { id, revision } = first;
assert.deepEqual(list(b), []);
assert.equal(run(b, "openWheel", { id }).status, 404);
assert.equal(write(b, { id, revision }).status, 409);
assert.equal(run(b, "removeWheel", { id, revision }).status, 409);
assert.equal(run(a, "openWheel", { id }).record, record);
for (let i = 1; i < 24; i++) assert.equal(write(a).status, 200);
assert.equal(list(a).length, 24);
assert.equal(write(a).status, 422);
assert.equal(write(b).status, 200);
assert.equal(list(b).length, 1);
const next = write(a, { id, revision });
assert.equal(next.status, 200);
assert.notEqual(next.revision, revision);
assert.equal(write(a, { id, revision }).status, 409);
assert.equal(run(a, "removeWheel", { id, revision }).status, 409);
assert.equal(
  run(a, "removeWheel", { id, revision: next.revision }).status,
  200,
);
assert.equal(write(a, { id, revision: next.revision }).status, 409);
assert.equal(write(a).status, 200);
assert.equal(list(a).length, 24);
assert.equal(list(b).length, 1);
const get = (who) => run(who, "getRecovery");
const put = (who, revision, value = record) =>
  run(who, "saveRecovery", { revision, record: value });
const clear = (who, revision) => run(who, "clearRecovery", { revision });
for (const who of [
  null,
  { ...a, workflow: {} },
  { ...a, role: "guest" },
  { ...a, actor: { kind: "agent", memberId: "a" } },
]) {
  for (const m of ["getRecovery", "saveRecovery", "clearRecovery"])
    assert.equal(run(who, m).status, 403);
}
assert.equal(get(a).status, 404);
for (const field of [
  { area: "Exampleville" },
  { preferences: { favourites: [], tastes: [], recent: [] } },
]) {
  assert.equal(
    put(a, null, JSON.stringify({ ...draft, ...field })).status,
    400,
  );
}
const saved = put(a, null);
assert.equal(saved.status, 200);
assert.equal(get(b).status, 404);
assert.equal(put(b, saved.revision).status, 409);
assert.equal(clear(b, saved.revision).status, 409);
assert.equal(get(a).record, record);
assert.equal(put(a, null).status, 409);
const latest = put(a, saved.revision);
assert.equal(latest.status, 200);
assert.equal(clear(a, saved.revision).status, 409);
assert.equal(put(a, saved.revision).status, 409);
assert.equal(put(b, null).status, 200);
assert.equal(clear(a, latest.revision).status, 200);
assert.equal(put(a, latest.revision).status, 409);
assert.equal(get(a).status, 404);
assert.equal(get(b).record, record);
assert.equal(list(a).length, 24);
console.log(
  "PASS recovery isolation, preference and area refusal, stale create, overwrite, deletion and resurrection, separate quota",
);
db.close();
console.log(
  "PASS two simulated members, agent and workflow denial, invalid input, 160 choices, 24 copies, stale update, deletion and reuse",
);
