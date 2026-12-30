import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { operate } from "../../../spin-draw/src/backend/session.mjs";
import { labels } from "../../../cut/timing.mjs";
import { parse as credits, encode } from "../../../sleeve/src/backend/credit.mjs";
import { inspect, compareChecks } from "../../../link-check/src/backend/check.mjs";
import { themes, rank } from "../../../top-nine/src/backend/rank.mjs";
import { compare } from "../../../usage-explainer/src/backend/compare.mjs";
import { bracket } from "../../../pass-the-phone/src/backend/play.mjs";
import { parse, share } from "../../../this-or-that/src/backend/pairs.mjs";

const text = file => readFileSync(new URL(file, import.meta.url), "utf8");
const json = file => JSON.parse(text(file));

// These are two different orders. A saved draw must never reshuffle.
for (const [file, current, next] of [["sam.json", "Sam", "Moss"], ["moss.json", "Moss", "Pippa"]]) {
  const ticket = text(file);
  const shown = operate({ticket});
  assert.equal(shown.speaker, current);
  assert.deepEqual(JSON.parse(shown.ticket), json(file));
  const advanced = operate({ticket, action: "next"});
  assert.equal(advanced.speaker, next);
  assert.deepEqual(JSON.parse(advanced.ticket), {...json(file), cursor: 2});
}
assert.ok(operate({ticket: text("moss.json").slice(0, -1)}).error);
assert.equal(labels(json("cues.json")), text("cut-labels.txt"));
assert.equal(encode(credits(text("sleeve-2.txt"))), text("sleeve-2.txt"));

const {before, after} = json("../../../link-check/example.json");
const fixed = inspect(after);
assert.equal(fixed.problems.length, 0);
assert.ok(text("link-check.txt").trimEnd().endsWith(
  ["No markup warnings", ...compareChecks(inspect(before), fixed)].join("\n")
));

const board = json("top-nine.json");
const live = themes["Live set"];
const swapped = [...live.items];
[swapped[0], swapped[8]] = [swapped[8], swapped[0]];
assert.deepEqual(board, {format:"ranked-nine/1", ...live, items:swapped});
const {alt} = rank(board.title, board.items);
assert.match(alt, /#1 Encore,.*#9 Opener\./);

const {input, result} = json("usage-2026-12-06.json");
assert.deepEqual(compare(...input), result);
const estimate = compare(input[0], input[1].replace("5700", "~5700"));
assert.equal(estimate.comparable, 3);
assert.equal(estimate.delta, -540);

const entries = json("../../../pass-the-phone/src/example.json").Bracket;
const allSecond = Array(7).fill(1);
assert.equal(bracket(entries, allSecond).winner, "Karaoke");
const retained = allSecond.slice(0, 3);
assert.deepEqual(bracket(entries, retained).pair, ["River stage", "Karaoke"]);
const {history, winner} = bracket(entries, [...retained, 0, 1, 1, 1]);
const lines = history.map(({pair, winner}) => pair.join(" vs ") + " → " + winner);
assert.equal([...lines, "Winner — " + winner].join("\n"), text("bracket.txt"));

const original = json("../../../this-or-that/src/example.json").join("\n");
const {rows} = parse(original);
assert.equal(share(rows), text("questions.txt"));
const answers = [2,1,1,2,1].map((side, i) => (i+1) + ". " + rows[i][side]);
assert.equal(answers.join("\n"), text("picks.txt"));
console.log("Eight managed App examples agree with the current source.");

import { resumeBracket } from "../../../pass-the-phone/src/backend/play.mjs";
const active = entries.join("\n");
assert.deepEqual(resumeBracket(text("quarter-finals.json"), ""), {pack:active, picks:retained});
assert.deepEqual(resumeBracket(text("bracket.txt"), active).picks, [...retained, 0, 1, 1, 1]);
assert.throws(() => resumeBracket(text("bracket.txt").replace("Winner — River stage","Winner — Film club"),active));
assert.throws(() => resumeBracket(text("bracket.txt"),active.replace("Karaoke","Dance")));
for (let size = 1; size <= 7; size++) {
  for (let n = 0; n < 2 ** size; n++) {
    const picks = n.toString(2).padStart(size,"0").split("").map(Number);
    const custom = ["A vs B → C", ...entries.slice(1)];
    const pack = custom.join("\n");
    const saved = {format:"bracket/1", entries:custom, picks};
    const expected = {pack,picks};
    assert.deepEqual(resumeBracket(JSON.stringify(saved),active),expected);
    const round = bracket(custom, picks);
    const report = round.history.map(({pair,winner}) => pair.join(" vs ") + " → " + winner);
    if (round.winner) report.push("Winner — " + round.winner);
    assert.deepEqual(resumeBracket(report.join("\r\n"),pack),expected);
  }
}
for(const picks of [[],[true],[2],[-1],["1"],Array(8).fill(0)])
  assert.throws(()=>resumeBracket(JSON.stringify({format:"bracket/1", entries, picks}),active));
for(const bad of ["", "x".repeat(8193), "{}", "null", "Night ferry vs Bike ride → Film club"])
  assert.throws(()=>resumeBracket(bad,active));
console.log("Recovered 254 partial and complete brackets from both formats.");
