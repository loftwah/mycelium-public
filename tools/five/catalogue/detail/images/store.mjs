// Owner restores exact public Maestro previews. Thumbnails and originals have separate stores.
import { decodePart, encodePart } from "./image.mjs";
import { sha256Bytes } from "./revision.mjs";
import { detailKeys } from "./detail-keys.mjs";
const width = 45000;
const fail = (status) => ({ status });
const rows = (db, q, ...args) => db.exec(q, ...args).toArray();
const first = (...args) => rows(...args)[0];
async function matches(bytes, ref) {
  if (typeof ref === "string")
    return (await sha256Bytes(bytes)).startsWith(ref);
  if (bytes.length !== ref[0]) return false;
  const header = new TextEncoder().encode("blob " + bytes.length + "\0");
  const file = new Uint8Array(header.length + bytes.length);
  file.set(header);
  file.set(bytes, header.length);
  const digest = await crypto.subtle.digest("SHA-1", file);
  return (
    Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("") === ref[1]
  );
}
export async function detailPart(sql, caller, write, p) {
  if (
    caller?.workflow !== undefined ||
    caller?.actor?.kind !== "member" ||
    !caller.actor.memberId ||
    !["owner", "member"].includes(caller.role) ||
    (write && caller.role !== "owner")
  )
    return fail(403);
  const ref = detailKeys.get(p.id);
  if (!ref || !Number.isInteger(p.index) || p.index < 0 || p.index >= 746)
    return fail(404);
  const key = JSON.stringify(ref);
  if (!write) {
    if (
      !first(
        sql,
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='share_detail_v1'",
      )
    )
      return fail(404);
    const part = first(
      sql,
      "SELECT bytes,size,digest FROM share_detail_v1 WHERE id=? AND ref=? AND idx=? AND ready=1",
      p.id,
      key,
      p.index,
    );
    if (!part) return fail(404);
    return {
      status: 200,
      size: part.size,
      digest: part.digest,
      bytes: encodePart(part.bytes),
    };
  }
  if (
    !Number.isInteger(p.size) ||
    p.size < 1 ||
    p.size > 33554432 ||
    p.index * width >= p.size ||
    (typeof ref === "string" ? !p.digest.startsWith(ref) : p.size !== ref[0])
  )
    return fail(400);
  const raw = decodePart(p.bytes, Math.min(width, p.size - width * p.index));
  if (!raw) return fail(400);
  sql.exec(
    "CREATE TABLE IF NOT EXISTS share_detail_v1(id TEXT,batch TEXT,ref TEXT,digest TEXT,size INTEGER,idx INTEGER,bytes BLOB,ready INTEGER DEFAULT 0,PRIMARY KEY(id,idx))",
  );
  const current = first(
    sql,
    "SELECT ref,batch,digest,size,ready FROM share_detail_v1 WHERE id=? AND idx=0",
    p.id,
  );
  if (current?.ref === key && current.ready)
    return fail(
      current.digest === p.digest && current.size === p.size ? 200 : 409,
    );
  const same =
    current?.ref === key &&
    current.digest === p.digest &&
    current.size === p.size;
  const batch = same ? current.batch : crypto.randomUUID();
  if (!same) {
    if (p.index !== 0) return fail(409);
    sql.exec("DELETE FROM share_detail_v1 WHERE id=?", p.id);
  }
  sql.exec(
    "INSERT INTO share_detail_v1(id,ref,digest,size,idx,bytes,batch) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id,idx) DO NOTHING",
    p.id,
    key,
    p.digest,
    p.size,
    p.index,
    raw,
    batch,
  );
  const count = Math.ceil(p.size / width);
  if (p.index !== count - 1) return fail(200);
  const parts = rows(
    sql,
    "SELECT idx,bytes FROM share_detail_v1 WHERE id=? AND ref=? AND digest=? ORDER BY idx",
    p.id,
    key,
    p.digest,
  );
  if (parts.length !== count) return fail(409);
  const all = new Uint8Array(p.size);
  for (const [index, part] of parts.entries())
    all.set(new Uint8Array(part.bytes), index * width);
  const valid =
    (await sha256Bytes(all)) === p.digest && (await matches(all, ref));
  if (!valid) {
    sql.exec(
      "DELETE FROM share_detail_v1 WHERE id=? AND ref=? AND digest=? AND batch=? AND ready=0",
      p.id,
      key,
      p.digest,
      batch,
    );
    return fail(400);
  }
  sql.exec(
    "UPDATE share_detail_v1 SET ready=1 WHERE id=? AND ref=? AND digest=? AND batch=?",
    p.id,
    key,
    p.digest,
    batch,
  );
  return fail(first(sql, "SELECT changes() AS n").n === count ? 200 : 409);
}
