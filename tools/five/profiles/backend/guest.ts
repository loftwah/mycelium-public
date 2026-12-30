import { prepareReceipts, fingerprint, recorded, receipt } from "./receipts";
import { encode, stride } from "./postcard-parts.mjs";
import {
  stage,
  cancel,
  read,
  store,
  photo,
  assembled,
  discard,
} from "./postcard-transfer";
// Member postcards belong to the profile owner, never to a reusable handle.
// png.ts is the MIT Guestbook validator at a332a106a8193a1b7381c8c871d0c165e21f3199.
import { sanitisePNG } from "./png.ts";
import { z } from "zod";
import { defineAppMethod } from "@fungi.computer/agar/backend-definition";
const handle = z.string().regex(/^[a-z0-9][a-z0-9._-]{0,39}$/);
const id = z.string().uuid();
const list = z.strictObject({
  handle,
  review: z.boolean(),
  guestbook: z.boolean().optional(),
  before: z.number().int().positive(),
});
const send = z.strictObject({
  operationId: id.optional(),
  handle,
  invite: id,
  author: z.string().trim().max(60),
  caption: z.string().trim().min(1).max(160),
  png: z.string().max(12000),
  consent: z.literal(true),
});
const change = z.strictObject({
  id,
  revision: z.number().int().positive(),
  action: z.enum([
    "approve",
    "list",
    "reject",
    "feature",
    "withdraw",
    "delete",
  ]),
});
const fail = (status: number, error: string) => ({ status, error });
const unavailable = () =>
  fail(404, "This guestbook is unavailable. Reopen the profile.");
const ok = (value: unknown) => ({ status: 200, data: JSON.stringify(value) });
const first = (sql: any, q: string, ...args: any[]) =>
  sql.exec(q, ...args).toArray()[0];
const exists = (sql: any, t: string) =>
  first(sql, "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", t);
function init(sql: any) {
  sql.exec(
    "CREATE TABLE IF NOT EXISTS lk_invitations(owner TEXT PRIMARY KEY,handle TEXT,shown INTEGER,invite TEXT UNIQUE)",
  );
  sql.exec(
    "CREATE TABLE IF NOT EXISTS lk_postcards(seq INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT UNIQUE,owner TEXT,visitor TEXT,handle TEXT,author TEXT,caption TEXT,png TEXT,state TEXT,revision INTEGER,history TEXT)",
  );
  sql.exec(
    "CREATE INDEX IF NOT EXISTS lk_by_owner ON lk_postcards(owner,handle,seq)",
  );
}
async function run(sql: any, caller: any, op: string, p: any) {
  const actor = caller?.actor,
    me = actor?.memberId;
  if (
    caller?.workflow !== undefined ||
    actor?.kind !== "member" ||
    typeof me !== "string" ||
    !me.trim() ||
    !["member", "owner"].includes(caller.role)
  )
    return fail(403, "Sign in as a member.");
  const now = () => new Date().toISOString();
  if (op === "change") {
    if (!exists(sql, "lk_postcards")) return unavailable();
    const row = first(
      sql,
      "SELECT state,revision,history FROM lk_postcards c WHERE id=? AND owner=? AND state!='deleted' AND EXISTS (SELECT 1 FROM lk_profiles u WHERE u.member=c.owner AND u.shownHandle=c.handle COLLATE NOCASE)",
      p.id,
      me,
    );
    if (!row) return unavailable();
    const next: any = {
      pending: { approve: "approved", reject: "rejected" },
      approved: { list: "listed", feature: "featured", withdraw: "withdrawn" },
      listed: { feature: "featured", withdraw: "withdrawn" },
      featured: { withdraw: "withdrawn" },
    };
    const state =
      p.action === "delete" ? "deleted" : next[row.state]?.[p.action];
    if (!state || row.revision !== p.revision)
      return fail(409, "Refresh before reviewing this postcard.");
    const history = JSON.stringify([
      ...JSON.parse(row.history),
      [state, now()],
    ]);
    sql.exec(
      "UPDATE lk_postcards SET state=?,revision=revision+1,history=?,png=CASE WHEN ? IN ('rejected','withdrawn','deleted') THEN '' ELSE png END WHERE owner=? AND id=? AND revision=?",
      state,
      history,
      state,
      me,
      p.id,
      p.revision,
    );
    return ok({ state });
  }
  if (op === "receipt") {
    const entry = recorded(sql, me, p.operationId);
    return ok(
      entry && entry.handle === p.handle
        ? {
            operationId: p.operationId,
            outcome: "completed",
            receipt: receipt(entry.id, p.operationId),
          }
        : { operationId: p.operationId, outcome: "not-recorded" },
    );
  }
  if (op === "cancel") return discard(sql, me, p.transfer);
  if (op === "photo") {
    const chunk = photo(sql, me, p);
    return chunk ? ok({ chunk }) : unavailable();
  }
  const upload = op === "finish" ? assembled(sql, me, p) : null;
  if (op === "finish" && !upload)
    return fail(
      409,
      "Upload incomplete or expired. Try sending the picture again.",
    );
  if (
    (op === "finish" || op === "send") &&
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(p.caption + p.author)
  )
    return fail(400, "Write a short message using ordinary text.");
  let png = "";
  if (upload || (op === "send" && p.png)) {
    try {
      const bytes = Uint8Array.from(atob(upload ?? p.png), (c) =>
        c.charCodeAt(0),
      );
      const clean = await sanitisePNG(bytes);
      png = encode(clean.bytes);
    } catch {
      if (upload) discard(sql, me, p.transfer);
      return fail(400, "Choose a valid PNG up to 1 MiB.");
    }
  }
  const digest = p.operationId ? await fingerprint(p, upload ?? p.png) : null;
  // Resolve visibility after decoding. No asynchronous work between lookup and write.
  const profile =
    exists(sql, "lk_profiles") &&
    first(
      sql,
      "SELECT member,shownVersion FROM lk_profiles WHERE shownHandle=?",
      p.handle,
    );
  if (!profile) return unavailable();
  const owner = profile.member;
  if (op === "invite") {
    if (owner !== me) return unavailable();
    if (p.version !== profile.shownVersion) return unavailable();
    init(sql);
    if (!p.open) {
      sql.exec(
        "INSERT OR REPLACE INTO lk_invitations VALUES(?,?,?,NULL)",
        me,
        p.handle,
        profile.shownVersion,
      );
      return ok({});
    }
    sql.exec(
      "INSERT OR REPLACE INTO lk_invitations VALUES(?,?,?,?)",
      me,
      p.handle,
      profile.shownVersion,
      crypto.randomUUID(),
    );
    return ok({});
  }
  const invitation =
    exists(sql, "lk_invitations") &&
    first(
      sql,
      "SELECT invite FROM lk_invitations WHERE owner=? AND handle=? AND shown=?",
      owner,
      p.handle,
      profile.shownVersion,
    );
  const invite = invitation?.invite;
  const counts =
    invite &&
    first(
      sql,
      "SELECT count(*) AS stored, sum(state='pending') AS pending FROM lk_postcards WHERE owner=? AND handle=? AND state!='deleted'",
      owner,
      p.handle,
    );
  const state = !invitation
    ? "closed"
    : !invite
      ? "paused"
      : counts.pending >= 16 || counts.stored >= 200
        ? "full"
        : "open";
  if (op === "send" || op === "finish" || op === "stage") {
    if (!invite || invite !== p.invite) return unavailable();
    if (p.operationId) {
      const prev = recorded(sql, me, p.operationId);
      if (prev) {
        if (upload) discard(sql, me, p.transfer);
        if (prev.handle !== p.handle || prev.body_digest !== digest)
          return fail(409, "That reference belongs to a different submission.");
        return ok(receipt(prev.id, p.operationId));
      }
    }
    if (state === "full") {
      if (op === "finish") discard(sql, me, p.transfer);
      return fail(
        409,
        "This guestbook is full. Keep your postcard and try again later.",
      );
    }
    if (op === "stage") return store(sql, me, p);
    if (op === "finish" && assembled(sql, me, p) !== upload)
      return fail(409, "Upload cancelled or already submitted.");
    prepareReceipts(sql);
    const postcardId = crypto.randomUUID();
    sql.exec(
      "INSERT INTO lk_postcards(id,owner,visitor,handle,author,caption,png,state,revision,history,operation_id,body_digest) VALUES(?,?,?,?,?,?,?,'pending',1,?,?,?)",
      postcardId,
      owner,
      me,
      p.handle,
      p.author,
      p.caption,
      png,
      JSON.stringify([["pending", now()]]),
      p.operationId ?? null,
      digest,
    );
    if (upload) discard(sql, me, p.transfer);
    return ok(receipt(postcardId, p.operationId));
  }
  if (p.review && owner !== me) return unavailable();
  const result: any = {
    mine: owner === me,
    state,
    invite: state === "open" ? invite : "",
  };
  if (exists(sql, "lk_postcards")) {
    const fields = p.review
      ? "seq,id,author,caption,png,state,revision,history"
      : "seq,author,caption,png";
    const item = first(
      sql,
      "SELECT " +
        fields +
        " FROM lk_postcards WHERE owner=? AND handle=? AND seq<? " +
        (p.review
          ? "AND state!='deleted' "
          : p.guestbook
            ? "AND state IN ('listed','featured') "
            : "AND state='featured' ") +
        "ORDER BY seq DESC LIMIT 1",
      owner,
      p.handle,
      p.before,
    );
    if (item) {
      if (item.png.length > stride) {
        const ref = p.review
          ? item
          : first(
              sql,
              "SELECT id,revision FROM lk_postcards WHERE seq=?",
              item.seq,
            );
        item.photo = {
          id: ref.id,
          revision: ref.revision,
          total: Math.ceil(item.png.length / stride),
        };
        item.png = "";
      }
      result.item = item;
    }
  }
  return ok(result);
}
const method = (op: string, input: z.ZodType, description: string) =>
  defineAppMethod({
    description,
    hidden: true,
    effect:
      op === "receipt" || op === "list" || op === "photo" ? "read" : "write",
    requires: [],
    input,
    output: z.strictObject({
      status: z.number().int(),
      data: z.string().optional(),
      error: z.string().optional(),
    }),
    handler: (p, context: any, caller) =>
      run(context.ctx.storage.sql, caller, op, input.parse(p)),
  });
export const guestMethods = {
  postcardReceipt: method(
    "receipt",
    z.strictObject({ handle, operationId: id }),
    "Check your own postcard submission reference.",
  ),
  stagePostcard: method(
    "stage",
    stage.extend({ handle }),
    "Transfer part of a member postcard.",
  ),
  cancelPostcard: method(
    "cancel",
    cancel,
    "Remove your unfinished picture transfer.",
  ),
  finishPostcard: method(
    "finish",
    send.omit({ png: true }).extend({ transfer: id }),
    "Check and submit a complete PNG for review.",
  ),
  postcardPhoto: method(
    "photo",
    read,
    "Read a permitted part of a postcard image.",
  ),
  guestPage: method(
    "list",
    list,
    "Read the guestbook, browse featured postcards or review your own submissions queue.",
  ),
  inviteGuests: method(
    "invite",
    z.strictObject({
      handle,
      open: z.boolean(),
      version: z.number().int().positive(),
    }),
    "Accept member postcards on your visible profile.",
  ),
  submitPostcard: method("send", send, "Send a postcard for owner review."),
  reviewPostcard: method(
    "change",
    change,
    "Moderate a postcard in your own guestbook.",
  ),
};
