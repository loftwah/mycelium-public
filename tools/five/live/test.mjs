import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { crc32 } from "node:zlib";
import assert from "node:assert/strict";
import { execute } from "./backend/database.mjs";
import { artworkRevision, sha256Bytes } from "./backend/revision.mjs";
import { imageMatches, partSize, maxBytes } from "./backend/image.mjs";

const temp = mkdtempSync(join(tmpdir(), "share-test-"));
const dbs = [];
const open = () => {
  const db = new DatabaseSync(join(temp, "state.sqlite"));
  dbs.push(db);
  return {
    db,
    sql: {
      exec(query, ...args) {
        const bound = args.map((x) =>
          x instanceof ArrayBuffer ? new Uint8Array(x) : x,
        );
        const rows = db.prepare(query).all(...bound);
        return { toArray: () => rows };
      },
    },
  };
};
const owner = { actor: { kind: "member", memberId: "one" }, role: "owner" };
const member = { actor: { kind: "member", memberId: "two" }, role: "member" };
const other = { actor: { kind: "member", memberId: "three" }, role: "owner" };
const key = { actor: { kind: "team-key", keyId: "fixture" } };
const agent = { actor: { kind: "agent", agentId: "robot" } };
const workflow = {
  ...owner,
  workflow: { armedBy: owner.actor, workflowId: "w", runId: "r", nodeId: "n" },
};
const guest = { actor: { kind: "guest", memberId: "one" }, role: "owner" };
const methods = [
  "library",
  "beginArtwork",
  "putPart",
  "approveArtwork",
  "discardArtwork",
  "withdrawArtwork",
  "readPart",
  "lookupArtwork",
  "saveShelf",
  "loadShelf",
];
let now = Date.UTC(2026, 11, 29);
const plain = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);
function png(size) {
  const pad = Buffer.alloc(size - plain.length);
  pad.writeUInt32BE(pad.length - 12);
  pad.write("tEXtNote", 4);
  pad.fill(65, 13, pad.length - 4);
  pad.writeUInt32BE(crc32(pad.subarray(4, -4)), pad.length - 4);
  return Buffer.concat([plain.subarray(0, 33), pad, plain.subarray(33)]);
}
async function details(file) {
  return {
    title: "  Garden  ",
    credit: "River Example",
    rights: "Approved for this installation",
    alt: "A sample image.",
    width: 1,
    height: 1,
    mime: "image/png",
    size: file.length,
    parts: Math.ceil(file.length / partSize),
    sha256: await sha256Bytes(file),
  };
}
const snapshot = {
  id: "existing-asset",
  record: "a".repeat(64),
  revision: "b".repeat(64),
};
const raw = (bytes, i) =>
  bytes.subarray(i * partSize, (i + 1) * partSize).toString("base64");
let a = open(),
  b = open();
const call = (method, data = {}, user = owner, host = a) =>
  execute(host.sql, user, method, data, () => now);
const status = async (p, expected = 200) => {
  const r = await p;
  assert.equal(r.status, expected, JSON.stringify(r).slice(0, 120));
  return r;
};
const parts = (id) =>
  a.db.prepare("SELECT count(*) AS n FROM share_chunks WHERE id=?").get(id).n;
async function upload(file, extra = {}) {
  const meta = { ...(await details(file)), ...extra };
  const { id } = await status(call("beginArtwork", meta));
  for (let index = meta.parts - 1; index >= 0; index--)
    await status(call("putPart", { id, index, bytes: raw(file, index) }));
  return id;
}
try {
  const file = png(60019);
  const meta = await details(file);
  for (const who of [
    workflow,
    guest,
    { ...owner, workflow: null },
    { actor: owner.actor },
    { ...owner, role: "guest" },
  ]) {
    for (const m of methods) await status(call(m, {}, who), 403);
  }
  for (const m of methods.filter((m) => m !== "lookupArtwork")) {
    for (const who of [key, agent, { ...agent, role: "owner" }])
      await status(call(m, {}, who), 403);
  }
  for (const m of [
    "beginArtwork",
    "putPart",
    "approveArtwork",
    "discardArtwork",
    "withdrawArtwork",
  ]) {
    await status(call(m, { ...meta, role: "owner" }, member), 403);
  }
  assert.deepEqual(await call("library"), {
    status: 200,
    owner: true,
    items: [],
    withdrawn: [],
  });
  assert.deepEqual(await call("library", {}, member), {
    status: 200,
    owner: false,
    items: [],
    withdrawn: [],
  });
  assert.deepEqual(await call("loadShelf", {}, member), {
    status: 200,
    version: 0,
    records: [],
  });
  assert.equal(
    a.db
      .prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table'")
      .get().n,
    0,
  );
  console.log(
    "PASS authority, guest, member, agent, key, armed workflow, fresh read-only store",
  );
  for (const patch of [
    { title: " " },
    { alt: "x".repeat(501) },
    { credit: "x".repeat(201) },
    { rights: "" },
    { mime: "image/svg+xml" },
    { sha256: "00" },
    { size: maxBytes + 1 },
    { parts: 2 },
    { width: 8193 },
    { height: 0 },
    { role: "owner" },
  ]) {
    await status(call("beginArtwork", { ...meta, ...patch }), 400);
  }
  const { id } = await status(call("beginArtwork", meta));
  const part = { id, index: 0, bytes: raw(file, 0) };
  await status(call("putPart", part, other), 404);
  await status(call("discardArtwork", { id }, other), 404);
  await status(call("approveArtwork", { id }, other), 404);
  await status(call("putPart", { ...part, bytes: "a" }), 400);
  await status(call("putPart", { ...part, index: meta.parts }), 400);
  await status(call("putPart", part));
  await status(call("putPart", part));
  await status(
    call("putPart", {
      ...part,
      bytes: Buffer.alloc(partSize).toString("base64"),
    }),
    409,
  );
  await status(call("approveArtwork", { id }), 409);
  await status(call("lookupArtwork", { id }, key), 404);
  await status(
    call("readPart", { id, index: 0, revision: snapshot.revision }),
    404,
  );
  assert.equal((await call("library")).items.length, 0);
  for (const index of [2, 1])
    await status(call("putPart", { id, index, bytes: raw(file, index) }));
  assert.equal(parts(id), 3);
  const competing = await Promise.all([
    call("approveArtwork", { id }),
    call("approveArtwork", { id }, owner, b),
  ]);
  assert.deepEqual(competing.map((x) => x.status).sort(), [200, 409]);
  await status(call("putPart", part), 404);
  await status(call("discardArtwork", { id }), 404);
  a.db.close();
  a = open();
  const {
    items: [item],
  } = await status(call("library", {}, member));
  assert.equal(item.title, "Garden");
  assert.equal(item.id, id);
  const { revision, record } = item;
  const reference = { id, revision, record };
  for (const who of [agent, key, member]) {
    const reply = await status(call("lookupArtwork", { id }, who));
    assert.deepEqual(Object.keys(reply).sort(), ["item", "status"]);
    assert.deepEqual(reply.item, item);
    assert.deepEqual(
      Object.keys(item).sort(),
      [...Object.keys(meta), "id", "record", "revision", "reviewedAt"].sort(),
    );
  }
  const obj = {
    assetId: id,
    revisionSource: JSON.stringify([
      meta.sha256,
      1,
      null,
      null,
      item.reviewedAt,
    ]),
  };
  assert.equal(await artworkRevision(obj), revision);
  if (process.argv[2]) {
    const original = await import(pathToFileURL(process.argv[2]));
    assert.equal(await original.artworkRevision(obj), revision);
    console.log("PASS original App Composer artworkRevision parity");
  }
  await status(
    call("readPart", { id, revision: snapshot.revision, index: 0 }, member),
    409,
  );
  const output = [];
  for (let index = 0; index < meta.parts; index++) {
    const r = await status(call("readPart", { id, index, revision }, member));
    output.push(Buffer.from(r.bytes, "base64"));
  }
  assert(Buffer.concat(output).equals(file));
  console.log(
    "PASS staged isolation, immutable parts, simultaneous approval, restart, exact bytes, scoped metadata",
  );
  const picks = { version: 0, records: [reference, snapshot] };
  const shelfRace = await Promise.all([
    call("saveShelf", picks, member),
    call("saveShelf", picks, member, b),
  ]);
  assert.deepEqual(shelfRace.map((x) => x.status).sort(), [200, 409]);
  assert.equal((await call("loadShelf", {}, owner)).version, 0);
  assert.deepEqual(
    (await call("loadShelf", {}, member, b)).records,
    picks.records,
  );
  await status(
    call("saveShelf", { version: 1, records: [reference, reference] }, member),
    400,
  );
  await status(
    call(
      "saveShelf",
      { version: 1, records: [{ ...reference, record: snapshot.record }] },
      member,
    ),
    409,
  );
  await status(
    call(
      "saveShelf",
      { version: 1, records: [{ ...reference, owner: "one" }] },
      member,
    ),
    400,
  );
  await status(
    call("withdrawArtwork", { id, revision: snapshot.revision }),
    409,
  );
  assert.equal(parts(id), 3);
  await status(call("withdrawArtwork", { id, revision }));
  assert.equal(parts(id), 0);
  assert.deepEqual(await call("library"), {
    status: 200,
    owner: true,
    items: [],
    withdrawn: [id],
  });
  for (const who of [agent, key, member, owner])
    await status(call("lookupArtwork", { id }, who), 404);
  await status(call("readPart", { id, revision, index: 2 }), 410);
  await status(call("approveArtwork", { id }), 404);
  assert.equal(
    a.db.prepare("SELECT info FROM share_uploads WHERE id=?").get(id).info,
    null,
  );
  await status(
    call("saveShelf", { version: 1, records: [reference] }, member),
    409,
  );
  assert.deepEqual(
    (await call("loadShelf", {}, member)).records,
    picks.records,
  );
  const maxRecords = Array.from({ length: 200 }, (_, i) => ({
    ...snapshot,
    id: "a".repeat(146) + i,
  }));
  await status(call("saveShelf", { version: 1, records: maxRecords }, member));
  await status(
    call(
      "saveShelf",
      { version: 2, records: [...maxRecords, snapshot] },
      member,
    ),
    400,
  );
  assert.deepEqual((await call("loadShelf", {}, member)).records, maxRecords);
  console.log(
    "PASS shelf isolation, optimistic concurrency, 200 records, revision binding, withdrawal and byte deletion",
  );
  for (const patch of [
    { sha256: "0".repeat(64) },
    { width: 2 },
    { mime: "image/jpeg" },
  ]) {
    const bad = await upload(plain, patch);
    await status(call("approveArtwork", { id: bad }), 422);
    await status(call("discardArtwork", { id: bad }));
    assert.equal(parts(bad), 0);
  }
  const canceled = await upload(file);
  const inflight = call("approveArtwork", { id: canceled });
  await status(call("discardArtwork", { id: canceled }, owner, b));
  await status(inflight, 409);
  assert.equal(parts(canceled), 0);
  const expired = await upload(file);
  now += 1800001;
  await status(call("approveArtwork", { id: expired }), 404);
  const bigFile = png(maxBytes);
  const big = await upload(bigFile);
  assert.equal(parts(expired), 0);
  await status(call("approveArtwork", { id: big }));
  assert.equal(parts(big), 140);
  const latest = (await call("lookupArtwork", { id: big }, agent)).item;
  const last = await status(
    call(
      "readPart",
      { id: big, revision: latest.revision, index: 139 },
      member,
    ),
  );
  assert.equal(last.bytes, raw(bigFile, 139));
  await status(call("withdrawArtwork", { id: big, revision: latest.revision }));
  assert.equal(parts(big), 0);
  console.log(
    "PASS failed digest and dimensions, concurrent cancellation, pending expiry, 4MiB and 140 parts",
  );

  if (process.argv[3] && process.argv[4]) {
    const fixtures = JSON.parse(readFileSync(process.argv[3]));
    let count = 0;
    for (const x of fixtures)
      for (const k of ["thumb", "full"])
        if (x[k]) {
          const { width, height } =
            k === "thumb" ? x.thumbnailSize : x.original;
          const mime = "image/" + x[k].split(".").pop().replace("jpg", "jpeg");
          const file = readFileSync(join(process.argv[4], x[k]));
          assert.ok(
            imageMatches(file, { width, height, mime, size: file.length }),
          );
          if (file.length > maxBytes) continue;
          const id = await upload(file, { width, height, mime });
          await status(call("approveArtwork", { id }));
          const { item } = await status(call("lookupArtwork", { id }, agent));
          const revision = item.revision;
          for (let index = 0; index < item.parts; index++) {
            const { bytes } = await status(
              call("readPart", { id, revision, index }, member),
            );
            assert.equal(bytes, raw(file, index));
          }
          await status(call("withdrawArtwork", { id, revision }));
          assert.equal(parts(id), 0);
          count++;
        }
    console.log("PASS local catalogue uploads, reads and withdrawals", count);
  }
  {
    const fullMeta = {
      title: "T".repeat(120),
      credit: "C".repeat(200),
      alt: '"'.repeat(500),
      rights: "R".repeat(300),
    };
    let blocked;
    for (let n = 0; n < 200; n++) {
      const id = await upload(plain, fullMeta);
      const response = await call("approveArtwork", { id });
      if (response.status === 413) {
        blocked = id;
        break;
      }
      assert.equal(response.status, 200);
    }
    assert.ok(blocked);
    a.db.exec("PRAGMA query_only=ON");
    const listing = await status(call("library", {}, member));
    const { id, revision } = listing.items[0];
    const bytes = Buffer.byteLength(JSON.stringify(JSON.stringify(listing)));
    assert.ok(bytes <= 224 * 1024);
    await status(call("lookupArtwork", { id }, agent));
    await status(call("lookupArtwork", { id: blocked }, agent), 404);
    await status(call("readPart", { id, revision, index: 0 }, member));
    await status(call("loadShelf", {}, member));
    a.db.exec("PRAGMA query_only=OFF");
    await status(call("withdrawArtwork", { id, revision }));
    await status(call("approveArtwork", { id: blocked }));
    console.log(
      "PASS read-only SQL, bounded library and replacement after withdrawal",
      bytes,
    );
  }
} finally {
  for (const d of dbs) if (d.isOpen) d.close();
  rmSync(temp, { recursive: true, force: true });
}
