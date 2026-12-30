import "./library-check.mjs";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { execute } from "./backend/database.mjs";
const db = new DatabaseSync(":memory:");
const sql = {
  exec(query, ...args) {
    const rows = db.prepare(query).all(...args);
    return { toArray: () => rows };
  },
};
const user = (id) => ({
  actor: { kind: "member", memberId: id },
  role: "member",
});
const owner = { ...user("host"), role: "owner" };
const a = user("a"),
  b = user("b");
const read = (u, previous = false) =>
  execute(sql, u, "openDrawing", { previous });
const save = (u, version, data) =>
  execute(sql, u, "saveDrawing", { version, data });
const clear = (u, version) => execute(sql, u, "clearDrawing", { version });
for (const caller of [
  null,
  { ...a, role: "guest" },
  { ...a, workflow: "x" },
  { ...owner, actor: { kind: "agent", memberId: "a" } },
  user(""),
]) {
  for (const result of [
    read(caller),
    save(caller, 0, "QUJD"),
    clear(caller, 0),
  ])
    assert.equal(result.status, 403);
}
assert.equal(read(a).version, 0);
assert.equal(save(a, 0, "QUJD").status, 200);
for (const other of [owner, b]) assert.equal(read(other).data, null);
assert.equal(save(b, 0, "REVG").status, 200);
assert.equal(save(a, 0, "R0hJ").status, 409);
assert.equal(clear(a, 0).status, 409);
assert.equal(save(a, 1, "x".repeat(60004)).status, 400);
assert.equal(save(a, 1, "<i/>").status, 400);
assert.equal(read(a).data, "QUJD");
assert.equal(save(a, 1, "R0hJ").version, 2);
assert.equal(read(a, true).data, "QUJD");
assert.equal(read(a).data, "R0hJ");
assert.equal(clear(a, 2).version, 3);
assert.equal(read(a).data, null);
assert.equal(read(a, true).data, null);
assert.equal(save(a, 0, "QUJD").status, 409);
assert.equal(read(b).data, "REVG");
console.log(
  "PASS member isolation, agent and workflow denial, stale write, removal, history and limits",
);

// A partially transferred image must never displace either complete version.
const large = user("large");
const send = (args, u = large) => execute(sql, u, "saveDrawing", args);
const part = (key, index, data) => ({ ...key, index, data, action: "part" });
const finish = (key) => ({ ...key, action: "commit" });
const piece = (version, index, previous = false) =>
  execute(sql, large, "openDrawing", { previous, version, index });
const key = { version: 1, total: 3, transfer: crypto.randomUUID() };
const head = "X".repeat(60000),
  mid = "Y".repeat(60000);
assert.equal(save(large, 0, "QUJD").version, 1);
assert.equal(send(part(key, 0, "QUJD")).status, 400);
assert.equal(send(part(key, 3, "QUJD")).status, 400);
assert.equal(send(part(key, 0, head)).status, 200);
assert.equal(send(part(key, 0, head)).status, 200);
assert.equal(send(part(key, 0, mid)).status, 409);
assert.equal(send(finish(key)).status, 409);
assert.equal(read(large).data, "QUJD");
assert.equal(read(large).pending, true);
assert.equal(send(part(key, 1, mid), b).status, 409);
assert.equal(send(part(key, 2, "YWJj")).status, 200);
assert.equal(send(finish(key)).status, 409);
assert.equal(send(part(key, 1, mid)).status, 200);
assert.equal(send(finish(key)).version, 2);
assert.equal(read(large, true).data, "QUJD");
assert.equal(read(large).total, 3);
assert.equal(piece(2, 1).data, mid);
assert.equal(piece(2, 2).data, "YWJj");
assert.equal(send(part({ ...key, version: 2 }, 0, head)).status, 409);
const newer = { ...key, version: 2, transfer: crypto.randomUUID() };
assert.equal(send(part(newer, 0, head)).status, 200);
assert.equal(save(large, 2, "REVG").version, 3);
assert.equal(piece(2, 2).status, 409);
assert.equal(piece(3, 2, true).data, "YWJj");
assert.equal(send(finish(newer)).status, 409);
const last = { ...key, version: 3, transfer: crypto.randomUUID() };
assert.equal(send(part(last, 0, head)).status, 200);
assert.equal(clear(large, 3).version, 4);
for (const table of ["drawing_parts", "drawing_pending"])
  assert.equal(
    db
      .prepare("SELECT COUNT(*) n FROM " + table + " WHERE member=?")
      .get("large").n,
    0,
  );
assert.equal(send(part(last, 1, mid)).status, 409);
assert.equal(read(b).data, "REVG");
console.log(
  "PASS interrupted large drawings, retries, mixed versions, reader conflicts and erasure",
);

// Exercise the installed reader against both formats, including missing chunks.
const { gzipSync } = await import("node:zlib");
const { randomBytes } = await import("node:crypto");
const legacy = JSON.stringify({ type: "excalidraw", elements: [] });
assert.equal(save(large, 4, gzipSync(legacy).toString("base64")).version, 5);
const payload = {
  elements: [],
  type: "excalidraw",
  files: {
    image: {
      id: "image",
      dataURL:
        "data:image/png;base64," + randomBytes(160000).toString("base64"),
    },
  },
};
const chunks = gzipSync(JSON.stringify(payload))
  .toString("base64")
  .match(/.{1,60000}/g);
const staged = {
  version: 5,
  total: chunks.length,
  transfer: crypto.randomUUID(),
};
for (const [index, data] of chunks.entries())
  assert.equal(send(part(staged, index, data)).status, 200);
assert.equal(send(finish(staged)).version, 6);
globalThis.window = {
  drawingMethod: (name, args) => execute(sql, large, name, args),
};
await import("./drafts.js");
const inspect = window.drawingDraft.inspect;
await assert.rejects(
  inspect({ elements: [{ id: "arrow", startBinding: { elementId: "gone" } }] }),
  /missing shape/,
);
await assert.rejects(
  inspect({ elements: [{ id: "arrow", endBinding: { elementId: "arrow" } }] }),
  /itself/,
);
const deleted = {
  elements: [
    { id: "arrow", isDeleted: true, startBinding: { elementId: "gone" } },
  ],
};
assert.equal(await inspect(deleted), deleted);
const reopen = () => window.drawingDraft.start(JSON.parse);
const current = await reopen();
assert.deepEqual(current.scene, payload);
assert.equal(current.recovered, false);
for (const i of [1, 0]) {
  db.prepare("DELETE FROM drawing_parts WHERE member=? AND part=?").run(
    "large",
    i,
  );
  const fallback = await reopen();
  assert.equal(fallback.recovered, true);
  assert.deepEqual(fallback.scene, JSON.parse(legacy));
}
assert.equal(clear(large, 6).version, 7);
delete globalThis.window;
console.log(
  "PASS reader retained previous snapshot after missing first or middle part",
);

// A partial upload can expire without giving up either complete drawing.
const interrupted = user("interrupted");
const post = (payload) => send(payload, interrupted);
const dab = { version: 2, total: 2, transfer: crypto.randomUUID() };
const newerDab = { ...dab, transfer: crypto.randomUUID() };
const discard = (args) => ({ ...args, action: "discard" });
assert.equal(save(interrupted, 0, "QUJD").status, 200);
assert.equal(save(interrupted, 1, "REVG").status, 200);
const good = read(interrupted);
const old = read(interrupted, true);
assert.equal(post(part(dab, 0, head)).status, 200);
assert.deepEqual(
  { ...read(interrupted).unfinished },
  { transfer: dab.transfer, total: 2 },
);
assert.equal(read(interrupted, true).unfinished, undefined);
assert.equal(post(part(newerDab, 0, mid)).status, 200);
assert.equal(post(discard(dab)).status, 409);
assert.equal(post(discard({ ...newerDab, version: 1 })).status, 409);
assert.equal(post(discard({ ...newerDab, total: 3 })).status, 409);
assert.equal(send(discard(newerDab), user("elsewhere")).status, 409);
for (const caller of [
  { ...interrupted, workflow: {} },
  { ...interrupted, actor: { kind: "agent" } },
])
  assert.equal(send(discard(newerDab), caller).status, 403);
assert.equal(read(interrupted).unfinished.transfer, newerDab.transfer);
sql.exec("UPDATE drawing_pending SET expires=0 WHERE member=?", "interrupted");
assert.equal(post(finish(newerDab)).status, 409);
assert.equal(post(discard(newerDab)).status, 200);
assert.equal(post(discard(newerDab)).status, 409);
assert.deepEqual(read(interrupted), good);
assert.deepEqual(read(interrupted, true), old);
assert.equal(
  sql
    .exec(
      "SELECT COUNT(*) AS n FROM drawing_parts WHERE member=?",
      "interrupted",
    )
    .toArray()[0].n,
  0,
);
console.log("PASS separate discard, replacement, expiry and member boundaries");
db.close();
