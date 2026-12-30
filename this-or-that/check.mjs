import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse, validate, share } from "./src/backend/pairs.mjs";
const source = JSON.parse(
  readFileSync(new URL("./src/example.json", import.meta.url)),
).join("\n");
const { rows } = parse(source);
assert.equal(rows.length, 5);
assert.deepEqual(parse(share(rows)).rows, rows);
for (const n of [5, 9, 11])
  assert.equal(validate(Array(n).fill("Day | Night").join("\n")).count, n);
for (const invalid of ["", "a|b", "a|a", "left|", "X".repeat(8193)])
  assert.equal(validate(invalid).valid, false);
assert.match(validate(source + "\nSame|same").error, /Line 6/);
console.log("Validation and round-trip checks passed");
import { shufflePack } from "./src/backend/pairs.mjs";
const mixed = parse(shufflePack(rows, () => 0)).rows;
assert.deepEqual(mixed, [...rows.slice(1),rows[0]].map(([q,a,b])=>[q,b,a]));
assert.equal(share(rows),share(parse(source).rows));
