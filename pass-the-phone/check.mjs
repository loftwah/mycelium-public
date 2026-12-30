import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { read, inspect, deal, bracket } from "./src/backend/play.mjs";
const examples = JSON.parse(
  readFileSync(new URL("./src/example.json", import.meta.url)),
);
const text = (k) => examples[k].join("\n");
for (let n = 0; n < 27; n++) {
  const picks = n.toString(3).padStart(3, "0").split("").map(Number);
  const result = inspect("Quiz", text("Quiz"), picks);
  assert.equal(
    result.points.reduce((a, b) => a + b, 0),
    3,
  );
  const winner =
    picks.find((i) => picks.filter((x) => x === i).length > 1) ?? picks[0];
  assert.equal(result.winner, examples.Quiz[0].split(" | ")[winner]);
  assert.equal(result.tie, new Set(picks).size === 3);
}
assert.ok(inspect("Quiz", text("Quiz"), [2, 1]).error);
assert.equal(
  inspect("Quiz", text("Quiz").replace("Moon camp", "Space port"), [0, 1, 2])
    .winner,
  "Space port",
);
for (let n = 0; n < 128; n++) {
  const picks = n.toString(2).padStart(7, "0").split("").map(Number);
  const rounds = examples.Bracket;
  const q = [0, 1, 2, 3].map((i) => rounds[i * 2 + picks[i]]);
  const semi = [q[picks[4]], q[2 + picks[5]]];
  assert.equal(
    inspect("Bracket", text("Bracket"), picks).winner,
    semi[picks[6]],
  );
  assert.deepEqual(bracket(rounds, picks.slice(0, 6)).pair, semi);
  assert.equal(bracket(rounds, picks.slice(0, 3)).history.length, 3);
}
assert.ok(inspect("Cards", text("Cards") + "\n" + examples.Cards[0]).error);
assert.ok(inspect("Bracket", text("Bracket"), [1]).error);
for (let i = 0; i < 100; i++)
  assert.equal(new Set(deal(examples.Cards)).size, 5);
console.log("27 quizzes, 128 brackets and 100 unique five-card deals passed");
