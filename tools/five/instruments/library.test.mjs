import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { library, stride } from "./library-backend.mjs";
import { memberLibrary } from "./library-client.mjs";
const db = new DatabaseSync(":memory:");
const sql = {
  exec(q, ...args) {
    const rows = db.prepare(q).all(...args);
    return { toArray: () => rows };
  },
};
const owner = { actor: { kind: "member", memberId: "one" }, role: "owner" };
const other = { actor: { kind: "member", memberId: "two" }, role: "member" };
const client = (who = owner) =>
  memberLibrary((method, p) => library(sql, who, method === "writeBeats", p));
const a = client(),
  b = client(other),
  stale = client();
assert.equal((await a.state()).enabled, false);
await assert.rejects(a.store("current", {}), /off/);
await a.change("enable");
for (const caller of [
  null,
  { ...owner, workflow: {} },
  { ...owner, role: "guest" },
  { ...owner, actor: { kind: "agent", memberId: "one" } },
]) {
  for (const write of [true, false])
    assert.equal(
      library(sql, caller, write, {
        op: write ? "erase" : "state",
        revision: 1,
      }).status,
      403,
    );
}
const beat = JSON.parse(
  readFileSync(new URL("./Four-bars.json", import.meta.url)),
);
await Promise.all(
  ["current", "recovery", "kit/rain", "beat/雪"].map((k) => a.store(k, beat)),
);
await stale.state();
await a.store("fav", [1, 2]);
await assert.rejects(stale.store("current", {}), /changed/);
await assert.rejects(stale.change("erase"), /Reopen/);
await b.state();
await b.change("enable");
assert.deepEqual(await b.store(), []);
await b.store("current", { other: true });
for (let n = 0; n < 26; n++) await a.store("beat/" + n, { n });
assert.equal((await a.store()).length, 31);
await a.store("beat/0", null, true);
assert.equal(await a.store("beat/0"), undefined);
const revision = (await a.state()).revision;
const part = {
  op: "put",
  name: "current",
  transfer: crypto.randomUUID(),
  total: 2,
  index: 0,
  revision,
  chunk: "a".repeat(stride),
};
const send = (p, now = 0) =>
  library(sql, owner, true, { ...part, ...p }, now).status;
assert.equal(send({}), 200);
assert.equal(send({}), 200);
assert.equal(send({ chunk: "b".repeat(stride) }), 409);
assert.equal(send({ op: "commit" }), 409);
assert.equal(send({ index: 1, chunk: "cA==" }, 1800000), 409);
assert.deepEqual(await a.store("current"), beat);
await a.change("pause");
assert.equal(send({ revision: revision + 1 }), 403);
await a.change("enable");
const name = "user-" + crypto.randomUUID(),
  bytes = new Uint8Array(32 * 1024 * 1024);
for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
await a.store(name, bytes.buffer);
const reopened = client();
await reopened.state();
assert.deepEqual(new Uint8Array(await reopened.store(name)), bytes);
assert.deepEqual(await reopened.store("beat/雪"), beat);
await assert.rejects(
  a.store(name, new ArrayBuffer(bytes.length + 1)),
  /32 MiB/,
);
await reopened.change("erase");
await assert.rejects(a.store("current", beat), /changed/);
for (const table of ["drum_records", "drum_parts", "drum_pending"])
  assert.equal(
    db.prepare("SELECT COUNT(*) n FROM " + table + " WHERE member=?").get("one")
      .n,
    0,
  );
assert.deepEqual(await b.store("current"), { other: true });
// Simulate terminating the page before the abort request can reach the host.
const sample = "user-" + crypto.randomUUID();
const kitData = new Uint8Array(48003).fill(41).buffer;
const firstCopy = [
  [sample, kitData],
  ["current", beat],
  ["beat/雪", beat],
];
const request = (m, p) => library(sql, owner, m === "writeBeats", p);
const count = (table) =>
  db.prepare("SELECT COUNT(*) n FROM " + table + " WHERE member=?").get("one")
    .n;
for (const failed of ["part", "record"]) {
  const offline = memberLibrary((m, p) => {
    if (
      p.op === "pause" ||
      (p.op === "put" &&
        (failed === "part" ? p.index === 1 : p.name === "current"))
    )
      throw Error("offline");
    return request(m, p);
  });
  await offline.state();
  await assert.rejects(offline.copy(firstCopy), /offline/);
  const fresh = client();
  const state = await fresh.state();
  assert.equal(state.enabled, false);
  assert.equal(count("drum_records"), 0);
  assert.equal(count("drum_copy"), failed === "part" ? 1 : 2);
  assert.equal(
    request("readBeats", { op: "list", revision: state.revision, offset: 0 })
      .status,
    403,
  );
  assert.equal(
    request("writeBeats", { op: "finishCopy", revision: state.revision })
      .status,
    409,
  );
  assert.deepEqual(await b.store("current"), { other: true });
}
const replay = client();
await replay.state();
assert.equal(await replay.copy(firstCopy), "saved");
assert.deepEqual(await replay.store(sample), kitData);
assert.deepEqual(await replay.store("beat/雪"), beat);
assert.equal(count("drum_copy"), 0);
assert.equal(count("drum_pending"), 0);
await replay.change("pause");
assert.equal(await replay.copy([["current", { replaced: true }]]), "reopen");
assert.deepEqual(await replay.store("current"), beat);
await replay.change("erase");
const lost = memberLibrary((m, p) => {
  const result = request(m, p);
  if (p.op === "finishCopy") throw Error("lost acknowledgement");
  return result;
});
await lost.state();
await assert.rejects(lost.copy(firstCopy), /lost acknowledgement/);
assert.equal(lost.stale, true);
const afterLost = client();
assert.equal((await afterLost.state()).enabled, true);
assert.deepEqual(await afterLost.store("current"), beat);
await afterLost.change("erase");
const race = memberLibrary(async (m, p) => {
  if (p.op === "finishCopy") {
    const second = client();
    await second.state();
    assert.equal(await second.copy([["current", { newer: true }]]), "saved");
  }
  return request(m, p);
});
await race.state();
await assert.rejects(race.copy(firstCopy), /Library changed/);
const winner = client();
await winner.state();
assert.deepEqual(await winner.store("current"), { newer: true });
assert.deepEqual(await winner.store(), ["current"]);
await winner.change("erase");
assert.equal(await winner.copy([]), "saved");
assert.deepEqual(await winner.store(), []);
await winner.change("erase");
for (const table of ["drum_parts", "drum_records", "drum_pending", "drum_copy"])
  assert.equal(count(table), 0);
console.log(
  "PASS interrupted first copy, retry, resume, lost response, concurrent replacement and cleanup",
);
db.close();
console.log(
  "SP-16 library passed including 32 MiB recovery, conflicts and member isolation",
);
