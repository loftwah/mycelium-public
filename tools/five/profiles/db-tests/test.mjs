import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execute } from "../backend/database.mjs";
import { validate, blank, snapshot, wireLimit } from "../backend/validate.mjs";

if (process.argv[2]) {
  for (const name of [
    "profile-settings-fields",
    "profile-tag-fields",
    "achievement-date",
  ]) {
    assert.deepEqual(
      readFileSync(new URL("../backend/" + name + ".mjs", import.meta.url)),
      readFileSync(join(process.argv[2], "public/brand/" + name + ".mjs")),
    );
  }
  console.log("PASS three original Linkarooie modules match byte for byte");
}
const temp = mkdtempSync(join(tmpdir(), "lk-profile-"));
const handles = [];
function open() {
  const db = new DatabaseSync(join(temp, "db.sqlite"));
  handles.push(db);
  return {
    db,
    exec(query, ...args) {
      const rows = db.prepare(query).all(...args);
      return { toArray: () => rows };
    },
  };
}
const me = {
  actor: { kind: "member", memberId: "member-one-internal" },
  role: "member",
};
const owner = {
  actor: { kind: "member", memberId: "owner-two-internal" },
  role: "owner",
};
const agent = { actor: { kind: "agent", agentId: "reader-robot" } };
const key = { actor: { kind: "team-key", keyId: "read-only" } };
const methods = [
  "saveProfile",
  "loadProfile",
  "showProfile",
  "hideProfile",
  "clearProfile",
  "stageProfile",
  "commitProfile",
  "profilePart",
  "readProfile",
];
const status = (reply, expected = 200) => {
  assert.equal(reply.status, expected, reply.error);
  assert.ok(!JSON.stringify(reply).includes("-internal"));
  assert.ok(
    Buffer.byteLength(JSON.stringify(JSON.stringify(reply))) < wireLimit,
  );
  if (expected !== 200)
    assert.deepEqual(Object.keys(reply).sort(), ["error", "status"]);
  return reply;
};
const uuid = () => crypto.randomUUID();
const card = (status = "published") => ({
  id: uuid(),
  status,
  title: "  " + status + " title  ",
  description: status + " text",
  group: "Music",
  icon: "book",
  url: "https://example.org",
  pinned: false,
});
const tag = (status = "published") => ({
  id: uuid(),
  status,
  label: status + " tag",
  description: "",
  citationURL: "https://example.org",
  citationLabel: "Example",
  relatedLabel: "",
  relatedURL: "",
});
const badge = (status = "published") => ({
  id: uuid(),
  status,
  title: status + " award",
  description: "",
  date: "2024-02-29",
  url: "",
  icon: "star",
});
function fixture(handle = "River-Stage") {
  const p = blank();
  Object.assign(p.config, {
    handle,
    title: "  Profile A  ",
    intro: "  Opening  ",
    github: "https://github.com",
    x: "https://x.com",
    bluesky: "https://bsky.app",
    linkedin: "https://linkedin.com",
    website: "https://example.org",
  });
  for (const state of ["published", "draft", "hidden", "published"]) {
    p.cards.push(card(state));
    p.tags.push(tag(state));
    p.achievements.push(badge(state));
  }
  return p;
}
let a = open(),
  b = open();
const call = (method, input = {}, user = me, store = a) =>
  execute(store, user, method, input);
const save = (version, profile, user = me, store = a) =>
  call(
    "saveProfile",
    { version, document: JSON.stringify(profile) },
    user,
    store,
  );
const read = (handle = "river-stage", user = agent, store = b) =>
  call("readProfile", { handle }, user, store);
const show = (version, user = me, store = a) =>
  call("showProfile", { version }, user, store);
const hide = (version, user = me, store = a) =>
  call("hideProfile", { version }, user, store);
const fresh = {
  status: 200,
  version: 0,
  document: null,
  shownHandle: "",
  shownVersion: 0,
};
try {
  for (const actor of [
    null,
    {},
    { ...me, role: "guest" },
    { ...owner, workflow: { runId: "x" } },
    { ...me, workflow: null },
    { ...agent, workflow: {} },
    { actor: { kind: "guest" }, role: "owner" },
    { actor: { kind: "member", memberId: " " }, role: "member" },
  ]) {
    for (const name of methods) status(call(name, {}, actor), 403);
  }
  for (const caller of [agent, key, { ...agent, role: "owner" }]) {
    for (const name of methods.slice(0, -1))
      status(call(name, {}, caller), 403);
  }
  for (const name of methods)
    status(call(name, { memberId: me.actor.memberId }, owner), 400);
  assert.deepEqual(call("loadProfile"), fresh);
  status(read(), 404);
  assert.equal(
    a.db
      .prepare("SELECT count(*) n FROM sqlite_master WHERE type='table'")
      .get().n,
    0,
  );
  status(call("saveProfile", { version: 0, document: "{" }), 400);
  status(save(0, { ...blank(), extra: "x" }), 400);
  status(save(0, blank()));
  status(show(1), 400);
  status(hide(1), 409);
  assert.deepEqual(call("loadProfile", {}, owner), fresh);
  console.log(
    "PASS empty store, actor isolation, guest and workflow refusal, agent and key restrictions",
  );
  const f = fixture();
  const expected = validate(f);
  assert.equal(expected.config.title, "Profile A");
  assert.equal(expected.cards[0].url, "https://example.org/");
  assert.equal(expected.tags[0].citationURL, "https://example.org/");
  assert.deepEqual(validate(expected), expected);
  const old = status(save(1, f));
  assert.deepEqual(JSON.parse(old.document), expected);
  status(save(1, blank(), me, b), 409);
  status(show(1, me, b), 409);
  status(read(), 404);
  const active = status(show(2));
  assert.equal(active.shownHandle, "River-Stage");
  assert.equal(active.version, 3);
  assert.equal(active.shownVersion, 3);
  for (const who of [me, owner, key, agent]) {
    const result = status(read("riVER-StAge", who));
    assert.deepEqual(Object.keys(result).sort(), [
      "document",
      "status",
      "version",
    ]);
    assert.equal(result.version, 3);
    assert.deepEqual(JSON.parse(result.document), snapshot(f));
    assert(!/draft|hidden/.test(result.document));
    for (const type of ["cards", "tags", "achievements"])
      assert.deepEqual(
        JSON.parse(result.document)[type].map((row) => row.id),
        [f[type][0].id, f[type][3].id],
      );
  }
  const later = fixture("Other-name");
  later.config.title = "Private changes";
  const edit = status(save(3, later));
  assert.equal(edit.shownVersion, 3);
  assert.equal(edit.shownHandle, "River-Stage");
  status(read("other-name"), 404);
  assert.deepEqual(JSON.parse(status(read()).document), snapshot(f));
  status(hide(3, me, b), 409);
  status(show(3, me, b), 409);
  const saved = status(save(0, fixture("RIVER-STAGE"), owner, b));
  status(show(1, owner), 409);
  assert.deepEqual(call("loadProfile", {}, owner), saved);
  const mine = status(show(4));
  assert.equal(mine.version, 5);
  status(read(), 404);
  assert.deepEqual(
    JSON.parse(status(read("other-name")).document),
    snapshot(later),
  );
  const theirs = status(show(1, owner));
  assert.equal(theirs.shownVersion, 2);
  const collision = status(save(2, fixture("other-NAME"), owner));
  status(show(3, owner), 409);
  assert.deepEqual(call("loadProfile", {}, owner), collision);
  assert.equal(status(read()).version, 2);
  assert.equal(status(read("Other-name")).version, 5);
  console.log(
    "PASS immutable reader snapshots, order, private edits, stale saves and handle changes, unique names",
  );
  a.db.close();
  a = open();
  a.db.exec("PRAGMA query_only=ON");
  assert.deepEqual(call("loadProfile"), mine);
  status(read("other-name", agent, a));
  a.db.exec("PRAGMA query_only=OFF");
  const hidden = status(hide(5));
  assert.deepEqual(hidden, { ...fresh, version: 6, document: mine.document });
  status(read("other-name"), 404);
  status(read("other-name", owner), 404);
  status(hide(5, me, b), 409);
  status(show(5, me, b), 409);
  assert.equal(
    a.db
      .prepare("SELECT shownDocument FROM lk_profiles WHERE member=?")
      .get(me.actor.memberId).shownDocument,
    null,
  );
  status(show(3, owner));
  status(read(), 404);
  assert.equal(status(read("other-name")).version, 4);
  console.log(
    "PASS restart, SQL read-only mode, withdrawal, handle reuse and stale show denial",
  );
  const invalid = [
    (p) => (p.config.title = " "),
    (p) => delete p.config.avatar,
    (p) => (p.config.handle = "@name"),
    (p) => (p.config.intro = "a".repeat(241)),
    (p) => (p.config.x = "https://x.com.test"),
    (p) => (p.config.bluesky = "https://example.org"),
    (p) => (p.config.avatar = "data:text/html,abc"),
    (p) => (p.cards[2].id = p.tags[0].id),
    (p) => (p.cards[0].id = "a".repeat(36)),
    (p) => (p.cards[0].group = "Provider"),
    (p) => (p.cards[0].status = "public"),
    (p) => (p.cards[0].pinned = 1),
    (p) => (p.cards[0].url = "javascript:alert(1)"),
    (p) => (p.cards[0].provider = "guestbook"),
    (p) => (p.cards[0].icon = "html"),
    (p) => (p.tags[0].citationURL = ""),
    (p) => (p.tags[0].relatedURL = "https://user:secret@example.org"),
    (p) => (p.tags[0].label = " "),
    (p) => (p.achievements[0].date = "1900-02-29"),
    (p) => (p.achievements[0].url = "http://example.org"),
    (p) => (p.achievements[0].title = "X".repeat(101)),
    (p) => (p.achievements[0].description = "\x00"),
    (p) => (p.cards = Array.from({ length: 65 }, () => card())),
    (p) => (p.tags = Array.from({ length: 13 }, () => tag())),
    (p) => (p.achievements = Array.from({ length: 9 }, () => badge())),
    (p) =>
      (p.cards = Array.from({ length: 9 }, () => ({
        ...card(),
        pinned: true,
      }))),
  ];
  for (const edit of invalid) {
    const p = fixture();
    edit(p);
    assert.throws(() => validate(p));
    status(save(6, p), 400);
  }
  const max = blank();
  max.cards = Array.from({ length: 64 }, (_, i) => ({
    ...card(),
    pinned: i < 8,
  }));
  max.achievements = Array.from({ length: 8 }, () => badge());
  max.tags = Array.from({ length: 12 }, () => tag());
  delete max.cards[0].status;
  assert.equal(validate(max).cards[0].status, "draft");
  const oversized = structuredClone(max);
  for (const row of oversized.cards) row.description = '"'.repeat(240);
  assert.doesNotThrow(() => validate(oversized));
  status(save(6, oversized), 413);
  assert.deepEqual(call("loadProfile"), hidden);
  const capacity = status(save(6, max));
  assert.deepEqual(JSON.parse(capacity.document), validate(max));
  console.log(
    "PASS",
    invalid.length,
    "invalid profiles denied, collection limits, oversized escaped document refusal and unchanged draft",
  );
  const clear = (version, user = me, store = a) =>
    call("clearProfile", { version }, user, store);
  status(clear(6, me, b), 409);
  status(clear(4, owner), 409);
  status(clear(7, agent), 403);
  status(clear(7, { ...me, workflow: {} }), 403);
  status(
    call("clearProfile", { version: 7, memberId: me.actor.memberId }, owner),
    400,
  );
  assert.deepEqual(call("loadProfile"), capacity);
  const cleared = status(clear(7));
  assert.deepEqual(cleared, { ...fresh, version: 8 });
  assert.equal(
    a.db
      .prepare(
        "SELECT length(document) AS bytes FROM lk_profiles WHERE member=?",
      )
      .get(me.actor.memberId).bytes,
    0,
  );
  assert.deepEqual(call("loadProfile", {}, me, b), cleared);
  status(save(0, fixture(), me, b), 409);
  status(save(7, fixture(), me, b), 409);
  status(clear(8), 409);
  status(show(8), 409);
  assert.equal(status(save(8, blank())).version, 9);
  status(clear(8, me, b), 409);
  assert.equal(status(read("other-name")).version, 4);
  console.log(
    "PASS hidden own draft clearing, tombstone version, stale recreation and cross-account protection",
  );
} finally {
  for (const db of handles) if (db.isOpen) db.close();
  rmSync(temp, { recursive: true, force: true });
}
