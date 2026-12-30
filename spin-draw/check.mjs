import assert from "node:assert/strict";
import { round } from "./src/backend/round.mjs";
const all = Array.from({ length: 160 }, (_, i) => "Person " + (i + 1));
let cases = 0;
for (let size = 2; size <= 160; size++) {
  const entries = all.slice(0, size);
  for (let n = 1; n <= Math.min(12, size); n++) {
    const result = round(entries.join("\n"), n === 1 ? undefined : n);
    assert.deepEqual([...result.turns].sort(), [...entries].sort());
    if (n > 1) {
      assert.equal(result.groups.length, n);
      assert.deepEqual(
        result.groups.flatMap((g) => g.members).sort(),
        [...entries].sort(),
      );
      const sizes = result.groups.map((g) => g.members.length);
      assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    }
    cases++;
  }
}
for (const invalid of [
  "",
  "solo",
  "r\nR",
  "a\nB\u202e",
  "é\ne\u0301",
  "A\n" + "B".repeat(57),
  all.join("\n") + "\nextra",
  "A\nB" + " ".repeat(12000),
])
  assert.ok(round(invalid).error);
for (const n of [1, 3, 0, 2.1, 13, NaN]) assert.ok(round("A\nB", n).error);
const names = all.join("\n");
const timings = Array.from({ length: 100 }, () => {
  const now = performance.now();
  round(names);
  return performance.now() - now;
}).sort((a, b) => a - b);
console.log({ cases, p95ms: timings[94] });
assert.ok(timings[94] < 50);
import { encode, restore, operate } from "./src/backend/session.mjs";
for (const teams of [undefined, 2, 12]) {
  const initial = operate({ names, teams });
  const { ticket } = initial;
  assert.equal(encode(restore(ticket).sheet), ticket);
  assert.deepEqual(operate({ ticket }), initial);
  for (const broken of [
    { picks: [] },
    { entries: ["A", "a"] },
    { cursor: -1 },
    { teams: 1 },
    { format: "bad" },
  ])
    assert.ok(
      operate({ ticket: JSON.stringify({ ...JSON.parse(ticket), ...broken }) })
        .error,
    );
  assert.ok(operate({ ticket, names }).error);
  if (teams) assert.ok(operate({ ticket, action: "next" }).error);
  else {
    const shifted = operate({ ticket, action: "defer" });
    assert.equal(shifted.speaker, operate({ ticket, action: "next" }).speaker);
    assert.ok(shifted.order.endsWith(". " + initial.speaker));
    assert.deepEqual(shifted, operate({ ticket, action: "defer" }));
    let last = initial;
    for (let i = 1; i < 160; i++)
      last = operate({ ticket: last.ticket, action: "next" });
    assert.ok(operate({ ticket: last.ticket, action: "next" }).error);
  }
}
console.log(
  "Saved orders, teams, cursor recovery, replay, damaged input and deferral passed.",
);

import { editLineup } from "./src/backend/lineup.mjs";
const base = {
  format: "spin-draw/1",
  entries: ["Ada", "Bo", "Cai", "Dee"],
  picks: [3, 2, 1, 0],
  cursor: 1,
};
const legacy = JSON.stringify(base);
assert.equal(encode(restore(legacy).sheet), legacy);
const stage = { title: "Thursday night", ahead: 2 };
const ticket = JSON.stringify({ ...base, stage });
const sheet = restore(ticket).sheet;
assert.equal(encode(sheet), ticket);
assert.deepEqual(
  JSON.parse(operate({ ticket, action: "defer" }).ticket).stage,
  stage,
);
for (const bad of [
  null,
  {},
  { title: "a", ahead: 3 },
  { title: "\u202e", ahead: 1 },
  { title: "b".repeat(49), ahead: 2 },
])
  assert.ok(restore(JSON.stringify({ ...base, stage: bad })).error);
const apply = (from, cmd, expected, speaker) => {
  const next = editLineup(from, cmd).sheet;
  assert.deepEqual(next.result.turns, expected);
  assert.equal(operate({ ticket: encode(next) }).speaker, speaker);
  assert.deepEqual(restore(encode(next)).sheet, next);
  return next;
};
const added = apply(
  sheet,
  { index: 4, label: " Eve ", position: 2 },
  ["Dee", "Cai", "Eve", "Bo", "Ada"],
  "Cai",
);
const moved = apply(
  added,
  { index: 4, label: "Ada L", position: 0 },
  ["Ada L", "Dee", "Cai", "Eve", "Bo"],
  "Cai",
);
const renamed = apply(
  moved,
  { index: 2, label: "Cai B", position: 1 },
  ["Ada L", "Cai B", "Dee", "Eve", "Bo"],
  "Cai B",
);
const shorter = apply(
  renamed,
  { index: 1, remove: true },
  ["Ada L", "Dee", "Eve", "Bo"],
  "Dee",
);
apply(
  { ...shorter, cursor: 3 },
  { index: 3, remove: true },
  ["Ada L", "Dee", "Eve"],
  "Eve",
);
const pair = apply(
  apply(sheet, { index: 0, remove: true }, ["Cai", "Bo", "Ada"], "Cai"),
  { index: 2, remove: true },
  ["Cai", "Bo"],
  "Cai",
);
assert.ok(editLineup(pair, { index: 0, remove: true }).error);
for (const label of ["", "aDa", "A\nb", "\u202e", "A".repeat(57)])
  assert.ok(editLineup(sheet, { index: 0, label, position: 0 }).error);
assert.equal(encode(sheet), ticket);
console.log(
  "Live edits, withdrawals, stage preferences and original tickets passed.",
);
