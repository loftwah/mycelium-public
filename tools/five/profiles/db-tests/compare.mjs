import assert from "node:assert/strict";
import { compareDraft, describe } from "../compare.mjs";
const initial = {
  config: { title: "Garden", intro: "Open" },
  cards: ["a", "b", "c"].map((id) => ({
    id,
    title: id,
    description: "",
    status: "draft",
  })),
  tags: [],
  achievements: [],
};
const fresh = () => structuredClone(initial);
const mine = fresh(),
  other = fresh();
mine.cards[0].description = "New";
other.cards[0].status = "hidden";
other.cards.reverse();
other.config.intro = "New address";
const merged = compareDraft(initial, mine, other).resolve();
assert.equal(merged.cards[2].description, "New");
assert.equal(merged.cards[2].status, "hidden");
assert.equal(merged.config.intro, "New address");
assert.deepEqual(compareDraft(initial, mine, mine).resolve(), mine);
const deleted = fresh();
deleted.cards.shift();
const overlap = compareDraft(initial, mine, deleted);
assert.equal(overlap.rows.length, 1);
assert.throws(() => overlap.resolve(), /Choose/);
assert.deepEqual(overlap.resolve(new Map([[overlap.rows[0], "mine"]])), mine);
assert.deepEqual(
  overlap.resolve(new Map([[overlap.rows[0], "saved"]])),
  deleted,
);
const left = fresh(),
  right = fresh();
left.cards.push(left.cards.shift());
right.cards.reverse();
left.cards.push({ id: "d", title: "Local" });
right.cards.push({ id: "e", title: "Saved" });
const order = compareDraft(initial, left, right);
const row = order.rows.find((r) => r.kind === "order");
assert.match(describe(row, row.saved), /^1\. c/);
assert.throws(() => order.resolve(), /Choose/);
for (const side of ["mine", "saved"]) {
  const result = order.resolve(new Map([[row, side]]));
  assert.deepEqual(
    result.cards.filter((c) => c.id < "d").map((c) => c.id),
    row[side],
  );
  assert.deepEqual(result.cards.map((c) => c.id).sort(), [
    "a",
    "b",
    "c",
    "d",
    "e",
  ]);
}
const media = compareDraft(
  { ...fresh(), media: { avatar: "one" } },
  { ...fresh(), media: { avatar: "two" } },
  fresh(),
);
assert.equal(media.rows.length, 1);
assert.equal(
  media.resolve(new Map([[media.rows[0], "saved"]])).media,
  undefined,
);
assert.equal(
  media.resolve(new Map([[media.rows[0], "mine"]])).media.avatar,
  "two",
);
const conflict = compareDraft(
  initial,
  { ...fresh(), config: { ...initial.config, title: "Local" } },
  { ...fresh(), config: { ...initial.config, title: "Changed" } },
);
assert.throws(() => conflict.resolve(), /Choose/);
assert.equal(
  conflict.resolve(new Map([[conflict.rows[0], "saved"]])).config.title,
  "Changed",
);
assert.deepEqual(
  initial.cards.map((c) => c.id),
  ["a", "b", "c"],
);
console.log(
  "PASS independent changes, matching copies, deletion, competing order, additions, pictures and titles",
);
