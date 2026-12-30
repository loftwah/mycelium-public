import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { blank, validate, snapshot } from "../backend/validate.mjs";
import { execute } from "../backend/database.mjs";
const profile = blank();
assert.deepEqual(validate(profile), profile);
for (const media of [
  null,
  [],
  {},
  { avatar: "data:image/jpeg;base64,AAAA" },
  { banner: "AAAA" },
  { avatar: "/9j/2Q==" },
  { avatar: "A".repeat(60000) },
  { url: "https://example.org/image.jpg" },
  { shareImage: 4 },
]) {
  assert.throws(() => validate({ ...profile, media }));
}
console.log(
  "PASS version 1, empty, oversized, unknown and malformed picture fields",
);
if (process.argv[2]) {
  const { profile: p, version } = JSON.parse(readFileSync(process.argv[2]));
  assert.equal(version, 2);
  assert.deepEqual(validate(p), p);
  assert.deepEqual(snapshot(p).media, p.media);
  const { avatar, banner, shareImage } = p.media;
  for (const media of [
    { avatar: banner },
    { shareImage: avatar },
    { banner: shareImage },
    { avatar: avatar.slice(0, -4) },
    { avatar: avatar + "AAAA" },
  ]) {
    assert.throws(() => validate({ ...p, media }));
  }
  const db = new DatabaseSync(":memory:");
  const store = {
    exec: (q, ...args) => {
      const rows = db.prepare(q).all(...args);
      return { toArray: () => rows };
    },
  };
  const member = {
    role: "member",
    actor: { kind: "member", memberId: "user-1" },
  };
  const other = {
    role: "member",
    actor: { kind: "member", memberId: "user-2" },
  };
  const agent = { actor: { kind: "agent", agentId: "reader" } };
  const call = (method, input, actor = member) =>
    execute(store, actor, method, input);
  const handle = p.config.handle;
  const small = { ...p, media: { avatar } };
  assert.equal(
    (await call("saveProfile", { version: 0, document: JSON.stringify(small) }))
      .status,
    200,
  );
  assert.equal((await call("readProfile", { handle }, other)).status, 404);
  assert.equal((await call("showProfile", { version: 1 })).status, 200);
  const visible = async (actor) =>
    JSON.parse((await call("readProfile", { handle }, actor)).document);
  assert.equal((await visible(other)).media.avatar, avatar);
  const text = await visible(agent);
  assert.equal(text.config.title, p.config.title);
  assert(!("media" in text));
  assert.equal((await call("loadProfile", {}, other)).document, null);
  assert.equal((await call("hideProfile", { version: 2 })).status, 200);
  assert.equal((await call("readProfile", { handle }, other)).status, 404);
  db.close();
  console.log(
    "PASS image sizes, damaged payloads, private drafts, member-only pictures, agent text and withdrawal",
  );
}
