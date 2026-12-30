import { encodedLimit, stride, parts } from "./postcard-parts.mjs";
import { z } from "zod";
const id = z.string().uuid();
const index = z.number().int().nonnegative().lt(parts);
const upload = { transfer: id, invite: id, consent: z.literal(true) };
const first = (sql: any, q: string, ...a: any[]) =>
  sql.exec(q, ...a).toArray()[0];
const exists = (sql: any) =>
  first(
    sql,
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='lk_postcard_parts'",
  );
const wait = {
  status: 409,
  error: "This upload expired or changed. Choose the picture again.",
};
const invalid = { status: 400, error: "Choose a valid PNG up to 1 MiB." };
const ok = { status: 200, data: "{}" };
const lifetime = 30 * 60 * 1000;
export const stage = z.strictObject({
  ...upload,
  index,
  total: z.number().int().min(2).max(parts),
  chunk: z
    .string()
    .min(4)
    .max(stride)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/),
});
export const cancel = z.strictObject({ transfer: id });
export const read = z.strictObject({
  id,
  index,
  revision: z.number().int().positive(),
  review: z.boolean(),
});
export function discard(sql: any, me: string, transfer: string) {
  if (exists(sql))
    sql.exec(
      "DELETE FROM lk_postcard_parts WHERE visitor=? AND transfer=?",
      me,
      transfer,
    );
  return ok;
}
export function store(sql: any, me: string, p: any) {
  if (
    p.chunk.length % 4 ||
    p.index >= p.total ||
    p.index * stride + p.chunk.length > encodedLimit ||
    (p.index < p.total - 1 &&
      (p.chunk.length !== stride || p.chunk.includes("=")))
  )
    return invalid;
  sql.exec(
    "CREATE TABLE IF NOT EXISTS lk_postcard_parts(visitor TEXT,transfer TEXT,invite TEXT,part INTEGER,total INTEGER,chunk TEXT,expires INTEGER,PRIMARY KEY(visitor,part))",
  );
  const now = Date.now();
  sql.exec("DELETE FROM lk_postcard_parts WHERE expires<=?", now);
  const head = first(
    sql,
    "SELECT transfer,invite,total,expires FROM lk_postcard_parts WHERE visitor=? AND part=0",
    me,
  );
  if (
    head &&
    (head.transfer !== p.transfer ||
      head.invite !== p.invite ||
      head.total !== p.total)
  )
    return wait;
  if (!head && p.index !== 0) return wait;
  sql.exec(
    "INSERT OR IGNORE INTO lk_postcard_parts VALUES(?,?,?,?,?,?,?)",
    me,
    p.transfer,
    p.invite,
    p.index,
    p.total,
    p.chunk,
    head?.expires ?? now + lifetime,
  );
  return first(
    sql,
    "SELECT chunk FROM lk_postcard_parts WHERE visitor=? AND part=?",
    me,
    p.index,
  ).chunk === p.chunk
    ? ok
    : wait;
}
export function assembled(sql: any, me: string, p: any) {
  if (!exists(sql)) return null;
  const rows = sql
    .exec(
      "SELECT part,total,chunk FROM lk_postcard_parts WHERE visitor=? AND transfer=? AND invite=? AND expires>? ORDER BY part",
      me,
      p.transfer,
      p.invite,
      Date.now(),
    )
    .toArray();
  if (!rows.length || rows.length !== rows[0].total) return null;
  return rows.map((row: any) => row.chunk).join("");
}
export function photo(sql: any, me: string, p: any) {
  // Recheck the profile and moderation on every request, including the last slice.
  if (
    !first(
      sql,
      "SELECT 1 FROM sqlite_master WHERE type='table' AND name='lk_postcards'",
    )
  )
    return null;
  return first(
    sql,
    `SELECT substr(c.png,?,?) AS chunk FROM lk_postcards c
 JOIN lk_profiles u ON c.owner=u.member AND u.shownHandle=c.handle COLLATE NOCASE
 WHERE c.id=? AND c.revision=? AND length(c.png)>?
 AND ${p.review ? "c.owner=?" : "c.state IN ('listed','featured')"}`,
    p.index * stride + 1,
    stride,
    p.id,
    p.revision,
    p.index * stride,
    ...(p.review ? [me] : []),
  )?.chunk;
}
