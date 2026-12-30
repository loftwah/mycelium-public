import assert from "node:assert/strict";
import { tapTempo, labels } from "./timing.mjs";
assert.equal(tapTempo([], 500).bpm, null);
assert.equal(tapTempo([0, 490], 1000).bpm, 120);
assert.equal(tapTempo([0], 1500).bpm, 40);
assert.equal(tapTempo([0], 250).bpm, 240);
assert.equal(tapTempo([0], 1501).bpm, null);
assert.equal(tapTempo([0], 100).bpm, null);
assert.equal(labels([{ seconds: 1, direction: "First\ncue" }, { seconds: 5, direction: "Final\tframe" }]),
  "0.000000\t1.000000\t1 First cue\n1.000000\t6.000000\t2 Final frame\n");
