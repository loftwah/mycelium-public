const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const assert = require("node:assert/strict");
const pulse = require("node:vm").runInNewContext(
  readFileSync(join(__dirname, "pulse.js"), "utf8") + "\npulse",
);
const rate = 11025,
  hop = 110;
assert.equal(pulse(new Float32Array(1000), rate, hop), 0);
assert.equal(pulse(new Float32Array(399), rate, hop), 0);
for (let bpm = 60; bpm <= 180; bpm++) {
  const period = (60 * rate) / hop / bpm;
  const input = new Float32Array(1600);
  for (let i = 0; i * period < input.length; i++)
    input[Math.round(i * period)] = 1;
  const estimate = pulse(input, rate, hop);
  assert(Math.abs(bpm - estimate) <= 1, bpm + " estimated as " + estimate);
}
