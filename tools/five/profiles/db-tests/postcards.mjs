import { receipts } from "./receipts.mjs";
import { deletion } from "./deletion.mjs";
import { capacity } from "./capacity.mjs";
import { fullPhoto } from "./full-photo.mjs";
import assert from "node:assert/strict";
export async function postcards(call, member, agent, armed, data, db) {
  const visitor = {
    ...member,
    role: "owner",
    actor: { kind: "member", memberId: "visitor" },
  };
  const page = { handle: "fixture", review: false, before: 2147483647 };
  const get = async (review = false, user = visitor) =>
    JSON.parse((await call("guestPage", { ...page, review }, user)).data);
  const invite = { handle: "fixture", version: 2, open: true };
  for (const who of [agent, armed])
    assert.equal((await call("guestPage", page, who)).status, 403);
  assert.equal((await get()).state, "closed");
  assert.equal((await call("inviteGuests", invite, visitor)).status, 404);
  assert.equal((await call("inviteGuests", invite)).status, 200);
  const send = {
    handle: page.handle,
    invite: (await get()).invite,
    author: "Visitor",
    caption: "Fictional beach day",
    consent: true,
    png: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4////fwAJ+wP9KobjigAAAABJRU5ErkJggg==",
  };
  await receipts(db, call, send, visitor, member, agent);
  await deletion(db, call, send, visitor, get, member);
  await capacity(db, call, send, visitor, get, member);
  assert.equal(
    (
      await call(
        "submitPostcard",
        { ...send, author: "bad\u0000alias" },
        visitor,
      )
    ).status,
    400,
  );
  await assert.rejects(
    call("submitPostcard", { ...send, consent: false }, visitor),
  );
  assert.equal(
    (await call("submitPostcard", { ...send, png: "AAAA" }, visitor)).status,
    400,
  );
  assert.equal((await call("submitPostcard", send, visitor)).status, 200);
  assert.equal((await get()).item, undefined);
  assert.equal(
    (await call("guestPage", { ...page, review: true }, visitor)).status,
    404,
  );
  const { id } = (await get(true, member)).item;
  const act = (action, revision, user = member) =>
    call("reviewPostcard", { action, id, revision }, user);
  assert.equal((await act("approve", 1, visitor)).status, 404);
  assert.equal((await act("feature", 1)).status, 409);
  assert.equal((await act("approve", 1)).status, 200);
  assert.equal((await get()).item, undefined);
  assert.equal((await act("feature", 2)).status, 200);
  const { item } = await get();
  assert.equal(item.png, send.png);
  assert.deepEqual(Object.keys(item).sort(), [
    "author",
    "caption",
    "png",
    "seq",
  ]);
  for (const [op, args] of [
    ["loadProfile", {}],
    ["readProfile", { handle: page.handle }],
  ])
    assert.ok(!(await call(op, args)).document.includes(send.caption));
  assert.equal((await act("withdraw", 3)).status, 200);
  assert.equal((await act("feature", 2)).status, 409);
  assert.equal((await get()).item, undefined);
  const audit = (await get(true, member)).item;
  assert.equal(audit.png, "");
  assert.deepEqual(
    JSON.parse(audit.history).map((x) => x[0]),
    ["pending", "approved", "featured", "withdrawn"],
  );
  assert.equal(
    (await call("inviteGuests", { ...invite, open: false })).status,
    200,
  );
  assert.equal((await call("submitPostcard", send, visitor)).status, 404);
  assert.equal((await get()).state, "paused");
  assert.equal((await call("inviteGuests", invite)).status, 200);
  const stale = { ...send, invite: (await get()).invite };
  await fullPhoto(call, member, visitor, agent, stale, db);
  return async () => {
    assert.equal((await call("guestPage", page)).status, 404);
    assert.equal((await call("saveProfile", data, visitor)).version, 1);
    assert.equal(
      (await call("showProfile", { version: 1 }, visitor)).version,
      2,
    );
    assert.equal((await get(true)).item, undefined);
    assert.equal((await call("submitPostcard", stale, member)).status, 404);
    await call("hideProfile", { version: 2 }, visitor);
    console.log(
      "PASS member postcard consent, PNG, moderation, visibility, export isolation, withdrawal, history and handle reuse",
    );
  };
}
