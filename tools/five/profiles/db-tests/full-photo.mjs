import assert from "node:assert/strict";
import { picture } from "./photo-size.mjs";
import { upload, download } from "../postcard-client.mjs";
import { limit, stride } from "../backend/postcard-parts.mjs";
export async function fullPhoto(call, member, visitor, agent, send, db) {
  const { png, ...payload } = send;
  const { file, stripped } = picture();
  assert.equal(file.length, limit);
  const image = new Blob([file]);
  const invoke = (user) => async (name, p) => {
    const r = await call(name, p, user);
    if (r.status !== 200)
      throw Object.assign(new Error(name + " " + p.index + " " + r.error), {
        friendly: r.error,
        status: r.status,
      });
    return JSON.parse(r.data);
  };
  const owner = invoke(member),
    guest = invoke(visitor);
  const page = { handle: send.handle, before: 2147483647 };
  const get = async (review) =>
    (await (review ? owner : guest)("guestPage", { ...page, review })).item;
  const controller = new AbortController();
  const noop = () => {};
  await assert.rejects(
    upload(
      guest,
      payload,
      new Blob([picture(1).file]),
      controller.signal,
      noop,
      noop,
    ),
    (e) => /1 MiB/.test(e.friendly),
  );
  let attempt;
  await assert.rejects(
    upload(
      async (n, p) => {
        if (n === "stagePostcard" && p.index === 0) attempt = p;
        return guest(n, p);
      },
      payload,
      image,
      controller.signal,
      (i) => {
        if (i > 4) controller.abort();
      },
      noop,
    ),
    (e) => /cancelled/.test(e.friendly),
  );
  assert.equal(
    (await call("stagePostcard", { ...attempt, index: 1 }, visitor)).status,
    409,
  );
  assert.equal((await call("stagePostcard", attempt, agent)).status, 403);
  assert.equal(
    (await call("stagePostcard", { ...attempt, index: 1 }, member)).status,
    409,
  );
  assert.equal((await call("stagePostcard", attempt, visitor)).status, 200);
  assert.equal(
    (
      await call(
        "stagePostcard",
        { ...attempt, chunk: "A".repeat(stride) },
        visitor,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await call(
        "finishPostcard",
        { ...payload, transfer: attempt.transfer },
        visitor,
      )
    ).status,
    409,
  );
  await guest("cancelPostcard", { transfer: attempt.transfer });
  const uploadBytes = async (data) => {
    const transfer = crypto.randomUUID();
    const raw = data.toString("base64"),
      total = Math.ceil(raw.length / stride);
    for (let index = 0; index < total; index++)
      await guest("stagePostcard", {
        ...attempt,
        transfer,
        total,
        index,
        chunk: raw.slice(index * stride, (index + 1) * stride),
      });
    return call("finishPostcard", { ...payload, transfer }, visitor);
  };
  assert.equal((await uploadBytes(picture(1).file)).status, 400);
  let retry = false,
    ref;
  await upload(
    async (n, p) => {
      const reply = await guest(n, p);
      if (n === "stagePostcard" && p.index === 3 && !retry) {
        retry = true;
        throw Error("Lost response");
      }
      if (n === "finishPostcard") {
        ref = p;
        throw Error("Lost final receipt");
      }
      return reply;
    },
    payload,
    image,
    new AbortController().signal,
    noop,
    noop,
  );
  assert(retry);
  const recovered = await guest("postcardReceipt", {
    handle: send.handle,
    operationId: ref.operationId,
  });
  assert.equal(recovered.outcome, "completed");
  assert.equal(recovered.receipt.id, (await get(true)).id);
  console.log("PASS lost final receipt recovered for 1 MiB photo");
  assert.equal((await call("finishPostcard", ref, visitor)).status, 409);
  const pending = await get(true);
  assert.equal(pending.state, "pending");
  assert.equal(await get(false), undefined);
  const part = { id: pending.id, revision: 1, index: 0, review: true };
  assert.equal((await call("postcardPhoto", part, visitor)).status, 404);
  assert.equal((await call("postcardPhoto", part, agent)).status, 403);
  assert.equal(
    await download(owner, pending.photo, true, noop),
    stripped.toString("base64"),
  );
  const change = (action, revision) =>
    owner("reviewPostcard", { id: pending.id, action, revision });
  await change("approve", 1);
  assert.equal((await call("postcardPhoto", part, member)).status, 404);
  const book = async () =>
    (await guest("guestPage", { ...page, review: false, guestbook: true }))
      .item;
  assert.equal(await book(), undefined);
  db.exec("SAVEPOINT guest_only");
  try {
    assert.equal(
      (
        await call(
          "reviewPostcard",
          { id: pending.id, action: "list", revision: 2 },
          visitor,
        )
      ).status,
      404,
    );
    await change("list", 2);
    const listed = await book();
    assert.equal(await get(false), undefined);
    assert.equal(
      await download(guest, listed.photo, false, noop),
      stripped.toString("base64"),
    );
    await change("withdraw", 3);
    assert.equal(await book(), undefined);
    assert.equal(
      (
        await call(
          "postcardPhoto",
          { ...part, revision: 3, review: false },
          visitor,
        )
      ).status,
      404,
    );
    console.log(
      "PASS private approval, guestbook only, full photo and withdrawn access",
    );
  } finally {
    db.exec("ROLLBACK TO guest_only; RELEASE guest_only");
  }
  await change("feature", 2);
  const featured = await get(false);
  assert.equal(
    await download(guest, featured.photo, false, noop),
    stripped.toString("base64"),
  );
  db.exec("SAVEPOINT delete_photo");
  try {
    await assert.rejects(
      download(
        async (n, p) => {
          if (p.index === 4) await change("delete", 3);
          return guest(n, p);
        },
        featured.photo,
        false,
        noop,
      ),
      (e) => e.status === 404,
    );
    assert.equal(await get(false), undefined);
    const prior = await get(true);
    assert.equal(prior.state, "withdrawn");
    assert.notEqual(prior.id, pending.id);
    assert.equal(
      (await call("postcardPhoto", { ...part, revision: 4 }, member)).status,
      404,
    );
    console.log("PASS deletion revokes a large picture mid-read");
  } finally {
    db.exec("ROLLBACK TO delete_photo; RELEASE delete_photo");
  }
  let revoked = false;
  await assert.rejects(
    download(
      async (n, p) => {
        if (p.index === 4) {
          await change("withdraw", 3);
          revoked = true;
        }
        return guest(n, p);
      },
      featured.photo,
      false,
      noop,
    ),
    (e) => e.status === 404,
  );
  assert(revoked);
  assert.equal(
    (
      await call(
        "postcardPhoto",
        { ...part, revision: 3, review: false },
        visitor,
      )
    ).status,
    404,
  );
  assert.equal(await get(false), undefined);
  assert.equal((await get(true)).png, "");
  console.log(
    "PASS 1 MiB, over limit, metadata removal, interrupted upload, duplicate, lost reply, roles and mid-read withdrawal",
  );
}
