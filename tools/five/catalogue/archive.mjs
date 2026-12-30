import { decodePart, encodePart } from "./image.mjs";
import { sha256Bytes } from "./revision.mjs";
import { sources, previewCount } from "./allowed.mjs";
const chunk = 45000;
const table = "share_archive_data_v1";
const exists = (sql) =>
  sql
    .exec("SELECT name FROM sqlite_master WHERE type='table' AND name=?", table)
    .toArray().length > 0;
function counts(sql) {
  const ready = [],
    previews = Array(previewCount).fill("0");
  if (exists(sql))
    for (const row of sql
      .exec(
        "SELECT digest, COUNT(*) AS n FROM share_archive_data_v1 GROUP BY digest",
      )
      .toArray()) {
      const source = sources.get(row.digest);
      if (source?.length !== row.n) continue;
      if (source.previewSlots)
        for (const slot of source.previewSlots) previews[slot] = "1";
      else ready.push(row.digest);
    }
  return { ready: ready.sort(), previews: previews.join("") };
}
export async function archive(sql, caller, method, input) {
  if (
    caller?.workflow !== undefined ||
    caller?.actor?.kind !== "member" ||
    !caller.actor.memberId ||
    !["owner", "member"].includes(caller.role)
  )
    return { status: 403 };
  if (method === "archiveImages") return { status: 200, ...counts(sql) };
  if (method === "installArchivePart" && caller.role !== "owner")
    return { status: 403 };
  const { digest, index } = input,
    parts = sources.get(digest);
  if (
    !parts ||
    !Number.isSafeInteger(index) ||
    index < 0 ||
    index >= parts.length
  )
    return { status: 404 };
  const size = index === parts.length - 1 ? parts.last : chunk;
  if (method === "installArchivePart") {
    const raw = decodePart(input.bytes, size);
    if (!raw || (await sha256Bytes(raw)) !== parts.hashes[index])
      return { status: 400 };
    sql.exec(
      "CREATE TABLE IF NOT EXISTS share_archive_data_v1 (digest TEXT NOT NULL, idx INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(digest,idx))",
    );
    sql.exec(
      "INSERT INTO share_archive_data_v1(digest,idx,data) VALUES(?,?,?) ON CONFLICT(digest,idx) DO UPDATE SET data=excluded.data WHERE data<>excluded.data",
      digest,
      index,
      raw,
    );
    return { status: 200 };
  }
  if (method !== "archivePart" || !exists(sql)) return { status: 404 };
  const row = sql
    .exec(
      "SELECT data FROM share_archive_data_v1 WHERE digest=? AND idx=? AND (SELECT COUNT(*) FROM share_archive_data_v1 WHERE digest=?)=?",
      digest,
      index,
      digest,
      parts.length,
    )
    .toArray()[0];
  if (
    !row ||
    row.data.byteLength !== size ||
    (await sha256Bytes(row.data)) !== parts.hashes[index]
  )
    return { status: 404 };
  return { status: 200, bytes: encodePart(row.data) };
}
