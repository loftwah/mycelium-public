import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { execute } from "../backend/database.mjs";
import {
  blank,
  validate,
  documentLimit,
  fits,
  partSize,
  wireLimit,
} from "../backend/validate.mjs";
const uuid = () => crypto.randomUUID();
const handle = "harbour";
export function largeFixture() {
  const profile = blank();
  profile.config.handle = handle;
  const url = "https://example.org/" + "w".repeat(1980);
  const shared = () => ({ id: uuid(), status: "published", description: "" });
  profile.cards = Array.from({ length: 64 }, (_, i) => ({
    ...shared(),
    title: "Card " + i,
    url,
    icon: "book",
    group: "Writing",
    pinned: i < 8,
  }));
  profile.tags = Array.from({ length: 12 }, (_, i) => ({
    ...shared(),
    label: "Tag " + i,
    citationLabel: "Source",
    citationURL: url,
    relatedLabel: "More",
    relatedURL: url,
  }));
  profile.achievements = Array.from({ length: 8 }, (_, i) => ({
    ...shared(),
    title: "Year " + i,
    date: "2020",
    url,
    icon: "heart",
  }));
  profile.cards[6].description = "🪴";
  const result = validate(profile);
  const excess = JSON.stringify(result).indexOf("🪴") - (partSize - 1);
  result.cards[0].url = url.slice(0, -excess);
  assert.equal(JSON.stringify(result).indexOf("🪴"), partSize - 1);
  return result;
}
const split = (document, version = 0, transfer = uuid()) => {
  const total = Math.ceil(document.length / partSize);
  return Array.from({ length: total }, (_, index) => ({
    version,
    transfer,
    index,
    total,
    chunk: document.slice(index * partSize, (index + 1) * partSize),
  }));
};
export async function testSDK(call) {
  const text = JSON.stringify(largeFixture());
  const parts = split(text, 4);
  for (const part of parts)
    assert.equal((await call("stageProfile", part)).status, 200);
  const first = await call("commitProfile", {
    transfer: parts[0].transfer,
    version: 4,
  });
  assert.equal(first.version, 5);
  assert.equal(first.total, parts.length);
  const pieces = [first.document];
  for (let index = 1; index < parts.length; index++) {
    const next = await call("profilePart", {
      handle: "",
      token: first.token,
      index,
      version: 5,
    });
    assert.equal(next.index, index);
    pieces.push(next.document);
  }
  assert.equal(pieces.join(""), text);
}
if (process.argv[1] === import.meta.filename) {
  const db = new DatabaseSync(":memory:");
  try {
    const sql = {
      exec(query, ...args) {
        const rows = db.prepare(query).all(...args);
        return { toArray: () => rows };
      },
    };
    const member = (id) => ({
      actor: { kind: "member", memberId: id },
      role: "member",
    });
    const a = member("user-a"),
      b = member("user-b"),
      agent = { actor: { kind: "agent", agentId: "reader" } };
    let now = 1;
    const call = async (name, data, expected = 200, caller = a) => {
      const reply = await execute(sql, caller, name, data, () => now);
      assert.equal(
        reply.status,
        expected,
        name + " -> " + reply.status + " " + (reply.error || ""),
      );
      assert(
        Buffer.byteLength(JSON.stringify(JSON.stringify(reply))) < wireLimit,
      );
      if (expected !== 200)
        assert.deepEqual(Object.keys(reply).sort(), ["error", "status"]);
      return JSON.parse(JSON.stringify(reply));
    };
    const profile = largeFixture();
    const text = JSON.stringify(profile);
    const parts = split(text);
    const first = parts[0];
    const transfer = first.transfer;
    const commit = { version: 0, transfer };
    const count = () => db.prepare("SELECT count(*) n FROM lk_parts").get().n;
    assert(fits("z".repeat(documentLimit)));
    assert(!fits("z".repeat(documentLimit) + "x"));
    assert(!fits("🌱".repeat(documentLimit / 4 + 1)));
    await call("stageProfile", { ...first, total: 49 }, 400);
    await call("stageProfile", { ...first, chunk: "small" }, 400);
    await call("stageProfile", parts[1], 409);
    await call("stageProfile", first);
    await call("stageProfile", first);
    await call("stageProfile", { ...first, chunk: "a".repeat(partSize) }, 409);
    await call("commitProfile", commit, 409);
    await call("stageProfile", parts[1], 409, b);
    await call("commitProfile", commit, 409, b);
    now += 1800001;
    await call("commitProfile", commit, 409);
    await call("stageProfile", parts[1], 409);
    assert.equal(count(), 0);
    await call("stageProfile", { ...first, transfer: uuid() });
    for (const row of parts) await call("stageProfile", row);
    assert.equal(count(), parts.length);
    const saved = await call("commitProfile", commit);
    assert.equal(saved.total, parts.length);
    assert.equal(saved.document, first.chunk);
    assert.equal(count(), 0);
    await call("commitProfile", commit, 409);
    await call("stageProfile", first, 409);
    const load = await call("loadProfile", {});
    assert.deepEqual(load, saved);
    const request = { version: 1, handle: "", index: 1, token: load.token };
    await call("profilePart", request, 409, b);
    await call("profilePart", request, 403, agent);
    await call("profilePart", { ...request, token: "f".repeat(64) }, 409);
    await call("profilePart", { ...request, index: 37 }, 400);
    const all = [load.document];
    db.exec("PRAGMA query_only=ON");
    for (let index = 1; index < load.total; index++) {
      const r = await call("profilePart", { ...request, index });
      assert.equal(r.token, load.token);
      assert.equal(r.index, index);
      all.push(r.document);
    }
    db.exec("PRAGMA query_only=OFF");
    assert.equal(all.join(""), text);
    console.log(
      "PASS",
      text.length,
      "UTF-16 units,",
      parts.length,
      "parts, 64 links, 12 tags, 8 achievements, split surrogate pair, expiry, retry and isolation",
    );
    const shown = await call("showProfile", { version: 1 });
    assert.equal(shown.shownVersion, 2);
    await call("profilePart", request, 409);
    await call("readProfile", { handle }, 413, agent);
    const visible = await call("readProfile", { handle }, 200, b);
    assert.equal(visible.document, parts[0].chunk);
    const link = { version: 2, handle, index: 1, token: visible.token };
    await call("profilePart", link, 200, b);
    const raced = call("profilePart", link, 404, b);
    await call("hideProfile", { version: 2 });
    await raced;
    await call("profilePart", link, 404, b);
    const other = largeFixture();
    other.config.title = "Second";
    const replacement = split(JSON.stringify(other));
    for (const row of replacement) await call("stageProfile", row, 200, b);
    await call(
      "commitProfile",
      { version: 0, transfer: replacement[0].transfer },
      200,
      b,
    );
    await call("showProfile", { version: 1 }, 200, b);
    await call("profilePart", link, 409, b);
    const changed = await call("readProfile", { handle });
    assert.equal(changed.version, 2);
    assert.notEqual(changed.token, visible.token);
    console.log(
      "PASS large agent rejection, withdrawal during digest, matching handle and version recycled by another member",
    );
    const tooLarge = split(" ".repeat(documentLimit + 1), 3);
    for (const row of tooLarge) await call("stageProfile", row);
    await call(
      "commitProfile",
      { version: 3, transfer: tooLarge[0].transfer },
      413,
    );
    assert.equal((await call("loadProfile", {})).version, 3);
    await call("clearProfile", { version: 3 });
    assert.equal(count(), 0);
    assert.equal((await call("loadProfile", {})).document, null);
    console.log(
      "PASS raw 512 KiB UTF-8 boundary, stale assembly denial and staged byte purge",
    );
  } finally {
    db.close();
  }
}
