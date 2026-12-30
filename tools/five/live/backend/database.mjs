import {
  partSize,
  maxBytes,
  dimensionsOK,
  decodePart,
  encodePart,
  imageMatches,
} from "./image.mjs";
import { approve, sha256Bytes } from "./revision.mjs";

const uploadLifetime = 30 * 60 * 1000;
const envelopeLimit = 224 * 1024;
const methods = new Set([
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
]);
const editor = new Set([
  "beginArtwork",
  "putPart",
  "approveArtwork",
  "discardArtwork",
  "withdrawArtwork",
]);
const hex = /^[0-9a-f]{64}$/;
const live =
  /^live-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const name = /^[a-zA-Z0-9_.-]{1,150}$/;
const shape = (obj, fields) =>
  obj &&
  typeof obj === "object" &&
  !Array.isArray(obj) &&
  Object.keys(obj).sort().join(" ") === fields.split(" ").sort().join(" ");
const matches = (s, pattern) => typeof s === "string" && pattern.test(s);
const ok = (values) => ({ status: 200, ...values });
const error = (status, error) => ({ status, error });
const missing = () => error(404, "Artwork unavailable.");
const denied = () => error(403, "This action is unavailable to this account.");
const bad = () => error(400, "Check the supplied details.");
const changed = () => error(409, "The artwork changed. Refresh the library.");
const bounded = (obj) =>
  new TextEncoder().encode(JSON.stringify(JSON.stringify(obj))).byteLength <=
  envelopeLimit;
const first = (sql, s, ...args) => sql.exec(s, ...args).toArray()[0];
const wrote = (sql) => first(sql, "SELECT changes() AS n").n === 1;
const ready = (sql) =>
  !!first(
    sql,
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='share_uploads'",
  );

// Only write methods create tables. Each visibility change and its byte removal
// are one SQLite statement, including all effects of the corresponding trigger.
export function initialize(sql) {
  for (const s of [
    "CREATE TABLE IF NOT EXISTS share_chunks (id TEXT NOT NULL, idx INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(id,idx))",
    "CREATE TABLE IF NOT EXISTS share_shelves (member TEXT PRIMARY KEY, version INTEGER NOT NULL, records TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS share_uploads (id TEXT PRIMARY KEY, state TEXT NOT NULL CHECK (state IN ('pending','live','gone')), owner TEXT, info TEXT, revision TEXT, expires INTEGER)",
    "CREATE INDEX IF NOT EXISTS share_state ON share_uploads(state,expires)",
    "CREATE TRIGGER IF NOT EXISTS share_withdraw AFTER UPDATE OF state ON share_uploads WHEN NEW.state='gone' BEGIN DELETE FROM share_chunks WHERE id=NEW.id; END",
    "CREATE TRIGGER IF NOT EXISTS share_cancel AFTER DELETE ON share_uploads BEGIN DELETE FROM share_chunks WHERE id=OLD.id; END",
  ])
    sql.exec(s);
}
function validated(input) {
  if (
    !shape(input, "title credit alt rights sha256 mime size width height parts")
  )
    return;
  const data = {};
  for (const [key, max] of Object.entries({
    title: 120,
    credit: 200,
    alt: 500,
    rights: 300,
  })) {
    const text = input[key];
    if (
      typeof text !== "string" ||
      !text.trim() ||
      text.trim().length > max ||
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202a-\u202e\u2066-\u2069]/u.test(
        text,
      )
    )
      return;
    data[key] = text.trim();
  }
  const { sha256, mime, size, width, height, parts } = input;
  if (
    !matches(sha256, hex) ||
    !["image/jpeg", "image/png", "image/webp"].includes(mime) ||
    !dimensionsOK(width, height) ||
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > maxBytes ||
    parts !== Math.ceil(size / partSize)
  )
    return;
  return { ...data, sha256, mime, size, width, height, parts };
}
function library(sql, owner) {
  const items = [],
    withdrawn = [];
  if (ready(sql))
    for (const r of sql
      .exec(
        "SELECT id,info FROM share_uploads WHERE state IN ('live','gone') ORDER BY rowid DESC",
      )
      .toArray()) {
      if (r.info === null) withdrawn.push(r.id);
      else items.push(JSON.parse(r.info));
    }
  return ok({ owner, items, withdrawn });
}
function begin(sql, member, input, now) {
  const meta = validated(input);
  if (!meta) return bad();
  initialize(sql);
  sql.exec(
    "DELETE FROM share_uploads WHERE state='pending' AND expires<=?",
    now,
  );
  if (
    first(sql, "SELECT COUNT(*) AS n FROM share_uploads WHERE state='pending'")
      .n >= 12 ||
    first(
      sql,
      "SELECT COUNT(*) AS n FROM share_uploads WHERE state='pending' AND owner=?",
      member,
    ).n >= 4
  )
    return error(
      429,
      "Finish or discard a pending transfer before starting another.",
    );
  const id = "live-" + crypto.randomUUID();
  sql.exec(
    "INSERT INTO share_uploads (id,state,owner,info,expires) VALUES (?,'pending',?,?,?)",
    id,
    member,
    JSON.stringify(meta),
    now + uploadLifetime,
  );
  return ok({ id });
}
function pending(sql, member, id, now) {
  const row = first(
    sql,
    "SELECT info FROM share_uploads WHERE id=? AND owner=? AND state='pending' AND expires>?",
    id,
    member,
    now,
  );
  return row && JSON.parse(row.info);
}
function put(sql, member, { id, index, bytes }, now) {
  const meta = pending(sql, member, id, now);
  if (!meta) return missing();
  if (!Number.isInteger(index) || index < 0 || index >= meta.parts)
    return bad();
  const data = decodePart(
    bytes,
    Math.min(partSize, meta.size - index * partSize),
  );
  if (!data) return bad();
  sql.exec(
    "INSERT OR IGNORE INTO share_chunks (id,idx,data) VALUES (?,?,?)",
    id,
    index,
    data,
  );
  // Exact retries are safe. Immutable chunks also protect approval across digest awaits.
  if (
    !wrote(sql) &&
    !first(
      sql,
      "SELECT 1 FROM share_chunks WHERE id=? AND idx=? AND data=?",
      id,
      index,
      data,
    )
  )
    return changed();
  return ok();
}
async function publish(sql, member, id, clock) {
  const data = pending(sql, member, id, clock());
  if (!data) return missing();
  const chunks = sql
    .exec("SELECT idx,data FROM share_chunks WHERE id=? ORDER BY idx", id)
    .toArray();
  if (chunks.length !== data.parts)
    return error(409, "Some image parts are missing.");
  const image = new Uint8Array(data.size);
  for (const [i, part] of chunks.entries()) {
    if (
      part.idx !== i ||
      part.data.byteLength !== Math.min(partSize, data.size - i * partSize)
    )
      return bad();
    image.set(new Uint8Array(part.data), i * partSize);
  }
  if (!imageMatches(image, data) || (await sha256Bytes(image)) !== data.sha256)
    return error(422, "The file does not match the submitted image.");
  const item = await approve(id, data, new Date(clock()).toISOString());
  // No await between the size check and compare-and-swap. The listing must fit
  // a single response, including escaped strings and the old host's envelope.
  const next = library(sql, false);
  next.items.unshift(item);
  if (!bounded(next) || next.items.length + next.withdrawn.length > 2048)
    return error(413, "This installation has reached its library limit.");
  sql.exec(
    "UPDATE share_uploads SET state='live',owner=NULL,info=?,revision=?,expires=NULL WHERE id=? AND owner=? AND state='pending' AND expires>?",
    JSON.stringify(item),
    item.revision,
    id,
    member,
    clock(),
  );
  return wrote(sql) ? ok() : changed();
}
function shelf(sql, member) {
  const old =
    ready(sql) &&
    first(
      sql,
      "SELECT version,records FROM share_shelves WHERE member=?",
      member,
    );
  return old
    ? ok({ version: old.version, records: JSON.parse(old.records) })
    : ok({ version: 0, records: [] });
}
function saveShelf(sql, member, { version, records }) {
  if (
    !Number.isSafeInteger(version) ||
    version < 0 ||
    version >= Number.MAX_SAFE_INTEGER ||
    !Array.isArray(records) ||
    records.length > 200
  )
    return bad();
  if (shelf(sql, member).version !== version)
    return error(409, "Your shortlist changed. Open it again.");
  const seen = new Set();
  for (const entry of records) {
    if (
      !shape(entry, "id revision record") ||
      !matches(entry.id, name) ||
      !matches(entry.revision, hex) ||
      !matches(entry.record, hex) ||
      seen.has(entry.id)
    )
      return bad();
    seen.add(entry.id);
    if (matches(entry.id, live)) {
      const row =
        ready(sql) &&
        first(
          sql,
          "SELECT info FROM share_uploads WHERE id=? AND revision=? AND state='live'",
          entry.id,
          entry.revision,
        );
      if (!row || JSON.parse(row.info).record !== entry.record)
        return changed();
    }
  }
  initialize(sql);
  const text = JSON.stringify(records);
  if (version === 0)
    sql.exec(
      "INSERT OR IGNORE INTO share_shelves (member,version,records) VALUES (?,1,?)",
      member,
      text,
    );
  else
    sql.exec(
      "UPDATE share_shelves SET version=version+1,records=? WHERE member=? AND version=?",
      text,
      member,
      version,
    );
  return wrote(sql)
    ? ok({ version: version + 1 })
    : error(409, "Your shortlist changed. Open it again.");
}

export async function execute(sql, caller, method, input, clock = Date.now) {
  const actor = caller?.actor;
  if (!methods.has(method) || caller?.workflow !== undefined) return denied();
  const member =
    actor?.kind === "member" &&
    typeof actor.memberId === "string" &&
    actor.memberId.length > 0 &&
    ["member", "owner"].includes(caller.role);
  const owner = member && caller.role === "owner";
  if (
    !member &&
    !(method === "lookupArtwork" && ["agent", "team-key"].includes(actor?.kind))
  )
    return denied();
  if (editor.has(method) && !owner) return denied();
  if (method === "library") return library(sql, owner);
  if (method === "beginArtwork")
    return begin(sql, actor.memberId, input, clock());
  if (method === "loadShelf") return shelf(sql, actor.memberId);
  if (method === "saveShelf") return saveShelf(sql, actor.memberId, input);
  const { id, revision, index } = input;
  if (!matches(id, live) || !ready(sql)) return missing();
  if (method === "putPart") return put(sql, actor.memberId, input, clock());
  if (method === "approveArtwork")
    return publish(sql, actor.memberId, id, clock);
  if (method === "discardArtwork") {
    sql.exec(
      "DELETE FROM share_uploads WHERE id=? AND state='pending' AND owner=?",
      id,
      actor.memberId,
    );
    return wrote(sql) ? ok() : missing();
  }
  const row = first(
    sql,
    "SELECT state,info,revision FROM share_uploads WHERE id=?",
    id,
  );
  if (!row || row.state !== "live")
    return row?.state === "gone" && method === "readPart"
      ? error(410, "Artwork withdrawn.")
      : missing();
  if (method === "lookupArtwork") return ok({ item: JSON.parse(row.info) });
  if (row.revision !== revision) return changed();
  if (method === "withdrawArtwork") {
    sql.exec(
      "UPDATE share_uploads SET state='gone',info=NULL,revision=NULL WHERE id=? AND state='live' AND revision=?",
      id,
      revision,
    );
    return wrote(sql) ? ok() : changed();
  }
  if (method === "readPart") {
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= JSON.parse(row.info).parts
    )
      return bad();
    const part = first(
      sql,
      "SELECT data FROM share_chunks WHERE id=? AND idx=?",
      id,
      index,
    );
    return part ? ok({ bytes: encodePart(part.data) }) : missing();
  }
  return denied();
}
