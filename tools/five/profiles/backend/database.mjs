import {
  validate,
  snapshot,
  fits,
  single,
  partSize,
  maxParts,
} from "./validate.mjs";

const fail = (status, error) => ({ status, error });
const denied = () => fail(403, "This account cannot perform that action.");
const absent = () => fail(404, "No profile is shown for that handle.");
const conflict = () =>
  fail(409, "Your profile changed. Reopen it before saving.");
const bad = () => fail(400, "Check the profile request.");
const first = (sql, query, ...args) => sql.exec(query, ...args).toArray()[0];
const ready = (sql) =>
  !!first(
    sql,
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='lk_profiles'",
  );
const revision = (row) => row?.version ?? 0;
const validVersion = (version) =>
  Number.isSafeInteger(version) &&
  version >= 0 &&
  version < Number.MAX_SAFE_INTEGER;
const methodInputs = {
  loadProfile: [],
  saveProfile: ["version", "document"],
  showProfile: ["version"],
  hideProfile: ["version"],
  clearProfile: ["version"],
  stageProfile: ["version", "transfer", "index", "total", "chunk"],
  commitProfile: ["version", "transfer"],
  profilePart: ["version", "index", "handle", "token"],
  readProfile: ["handle"],
};
function privateState(sql, member) {
  const row =
    ready(sql) &&
    first(
      sql,
      "SELECT version,NULLIF(document,'') AS document,shownHandle,shownVersion FROM lk_profiles WHERE member=?",
      member,
    );
  return {
    status: 200,
    version: revision(row),
    document: row?.document ?? null,
    shownHandle: row?.shownHandle ?? "",
    shownVersion: row?.shownVersion ?? 0,
  };
}
function read(sql, handle) {
  if (
    typeof handle !== "string" ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,39}$/.test(handle) ||
    !ready(sql)
  )
    return absent();
  const row = first(
    sql,
    "SELECT shownVersion AS version, shownDocument AS document FROM lk_profiles WHERE shownHandle=? AND shownDocument IS NOT NULL",
    handle,
  );
  return row
    ? { status: 200, version: row.version, document: row.document }
    : absent();
}
function initialize(sql) {
  sql.exec(`CREATE TABLE IF NOT EXISTS lk_profiles (
 member TEXT PRIMARY KEY NOT NULL,
 version INTEGER NOT NULL CHECK(version>0),
 document TEXT NOT NULL,
 shownHandle TEXT COLLATE NOCASE UNIQUE,
 shownVersion INTEGER NOT NULL DEFAULT 0,
 shownDocument TEXT,
 CHECK ((shownHandle IS NULL AND shownVersion=0 AND shownDocument IS NULL)
     OR (shownHandle IS NOT NULL AND shownVersion BETWEEN 1 AND version AND shownDocument IS NOT NULL))
 )`);
}
function save(sql, member, version, document) {
  if (typeof document !== "string") return bad();
  if (!fits(document))
    return fail(413, "The profile is too large. Shorten the text or links.");
  let input;
  try {
    input = JSON.parse(document);
  } catch {
    return bad();
  }
  let normalized;
  try {
    normalized = JSON.stringify(validate(input));
  } catch (e) {
    return fail(e.status === 413 ? 413 : 400, e.message);
  }
  if (version === 0) {
    initialize(sql);
    sql.exec(
      "INSERT OR IGNORE INTO lk_profiles(member,version,document) VALUES(?,1,?)",
      member,
      normalized,
    );
  } else {
    sql.exec(
      "UPDATE lk_profiles SET version=version+1,document=? WHERE member=? AND version=?",
      normalized,
      member,
      version,
    );
  }
}

const transferId =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const validTransfer = (value) =>
  typeof value === "string" && transferId.test(value);
const staging = (sql) =>
  !!first(
    sql,
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='lk_parts'",
  );
function stage(sql, member, { version, transfer, index, total, chunk }, now) {
  if (
    !validTransfer(transfer) ||
    !Number.isInteger(total) ||
    total < 1 ||
    total > maxParts ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= total ||
    typeof chunk !== "string" ||
    chunk.length < 1 ||
    chunk.length > partSize ||
    (index !== total - 1 && chunk.length !== partSize)
  )
    return bad();
  sql.exec(
    "CREATE TABLE IF NOT EXISTS lk_parts(member TEXT NOT NULL,part INTEGER NOT NULL,version INTEGER NOT NULL,transfer TEXT NOT NULL,total INTEGER NOT NULL,chunk TEXT NOT NULL,expires INTEGER NOT NULL,PRIMARY KEY(member,part))",
  );
  sql.exec("CREATE INDEX IF NOT EXISTS lk_expiry ON lk_parts(expires)");
  sql.exec("DELETE FROM lk_parts WHERE expires<=?", now);
  if (index === 0)
    sql.exec(
      "DELETE FROM lk_parts WHERE member=? AND transfer<>?",
      member,
      transfer,
    );
  const active = first(
    sql,
    "SELECT version,transfer,total,expires FROM lk_parts WHERE member=? AND part=0",
    member,
  );
  if (
    (!active && index !== 0) ||
    (active &&
      (active.version !== version ||
        active.total !== total ||
        active.transfer !== transfer))
  )
    return conflict();
  // JSON escapes a surrogate sliced across a UTF-16 boundary. SQLite must never
  // receive that lone half as a UTF-8 string or it will turn into U+FFFD.
  const text = JSON.stringify(chunk);
  sql.exec(
    "INSERT OR IGNORE INTO lk_parts(member,part,version,transfer,total,chunk,expires) VALUES(?,?,?,?,?,?,?)",
    member,
    index,
    version,
    transfer,
    total,
    text,
    active?.expires ?? now + 1800000,
  );
  return first(
    sql,
    "SELECT 1 FROM lk_parts WHERE member=? AND part=? AND chunk=?",
    member,
    index,
    text,
  )
    ? { status: 200 }
    : conflict();
}
function commit(sql, member, { version, transfer }, now) {
  if (!validTransfer(transfer)) return bad();
  if (!staging(sql)) return conflict();
  const rows = sql
    .exec(
      "SELECT part,total,chunk FROM lk_parts WHERE member=? AND transfer=? AND version=? AND expires>? ORDER BY part",
      member,
      transfer,
      version,
      now,
    )
    .toArray();
  if (
    !rows.length ||
    rows.length !== rows[0].total ||
    rows.some((row, i) => row.part !== i || row.total !== rows.length)
  )
    return fail(409, "The upload expired or is incomplete. Save again.");
  return save(
    sql,
    member,
    version,
    rows.map((row) => JSON.parse(row.chunk)).join(""),
  );
}
function written(sql, id) {
  if (staging(sql)) sql.exec("DELETE FROM lk_parts WHERE member=?", id);
  return deliver(sql, id, "", true);
}
async function piece(sql, id, handle, row, request) {
  const { version, document } = row;
  const index = request?.index ?? 0;
  const total = Math.ceil(document.length / partSize);
  if (!Number.isInteger(index) || index < 0 || index >= total) return bad();
  // A handle can be released and claimed by another member at the same version.
  // Bind every chunk to the entire serialized snapshot, then recheck access
  // after the digest promise yields to concurrent writes.
  const bytes = new TextEncoder().encode(JSON.stringify([version, document]));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const token = Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  const latest = handle ? read(sql, handle) : privateState(sql, id);
  if (latest.status !== 200) return latest;
  if (
    latest.version !== version ||
    latest.document !== document ||
    (request && request.token !== token)
  )
    return conflict();
  return {
    ...(request ? { status: 200, version, index } : row),
    total,
    token,
    document: document.slice(index * partSize, (index + 1) * partSize),
  };
}
function deliver(sql, id, handle, member, request) {
  const row = handle ? read(sql, handle) : privateState(sql, id);
  if (row.status !== 200) return row;
  if (
    request &&
    (!row.document || row.version !== request.version || single(row.document))
  )
    return conflict();
  // Scoped readers receive the published text and links. Keep image bytes
  // in the member UI even when a small portrait fits in a single response.
  if (!member && row.document) {
    const item = JSON.parse(row.document);
    if (item.media) {
      delete item.media;
      row.document = JSON.stringify(item);
    }
  }
  if (!row.document || single(row.document)) return row;
  if (!member) return fail(413, "Open this large profile in Oyster.");
  return piece(sql, id, handle, row, request);
}
// No asynchronous gap between version check and write. SQL also guards each
// mutation. The UNIQUE index reserves only the actively shown handle.
export function execute(sql, caller, method, input, clock = Date.now) {
  const actor = caller?.actor;
  if (caller?.workflow !== undefined || !Object.hasOwn(methodInputs, method))
    return denied();
  const member =
    actor?.kind === "member" &&
    ["owner", "member"].includes(caller.role) &&
    typeof actor.memberId === "string" &&
    actor.memberId.trim().length > 0;
  if (
    !member &&
    !(method === "readProfile" && ["agent", "team-key"].includes(actor?.kind))
  )
    return denied();
  const keys = methodInputs[method];
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    Object.keys(input).length !== keys.length ||
    keys.some((k) => !Object.hasOwn(input, k))
  )
    return bad();
  if (method === "readProfile")
    return input.handle ? deliver(sql, null, input.handle, member) : absent();
  if (method === "profilePart") {
    if (
      typeof input.handle !== "string" ||
      !validVersion(input.version) ||
      !Number.isInteger(input.index) ||
      input.index < 0 ||
      input.index >= maxParts ||
      typeof input.token !== "string" ||
      !/^[a-f0-9]{64}$/.test(input.token)
    )
      return bad();
    return deliver(sql, actor.memberId, input.handle, true, input);
  }
  const id = actor.memberId;
  if (method === "loadProfile") return deliver(sql, id, "", true);
  const current = privateState(sql, id);
  const { version } = input;
  if (!validVersion(version)) return bad();
  if (current.version !== version) return conflict();
  if (method === "stageProfile") return stage(sql, id, input, clock());
  if (method === "commitProfile") {
    const error = commit(sql, id, input, clock());
    if (error) return error;
  } else if (method === "saveProfile") {
    if (typeof input.document === "string" && !single(input.document))
      return fail(413, "Use the large profile transfer.");
    const error = save(sql, id, version, input.document);
    if (error) return error;
  } else if (!current.document) return fail(409, "Save the profile first.");
  else if (method === "showProfile") {
    const next = snapshot(JSON.parse(current.document));
    const handle = next.config.handle;
    if (!handle)
      return fail(400, "Choose a handle before showing your profile.");
    sql.exec(
      "UPDATE OR IGNORE lk_profiles SET version=version+1,shownHandle=?,shownVersion=version+1,shownDocument=? WHERE member=? AND version=?",
      handle,
      JSON.stringify(next),
      id,
      version,
    );
    if (first(sql, "SELECT changes() AS n").n !== 1)
      return fail(
        409,
        "This handle is in use or your profile changed. Reopen your profile and check the handle.",
      );
    return written(sql, id);
  } else if (method === "clearProfile") {
    if (current.shownHandle)
      return fail(409, "Hide the profile before clearing your draft.");
    // An empty string cannot be a profile. Retain only a revision tombstone
    // in the original non-null column to prevent an earlier tab recreating it.
    sql.exec(
      "UPDATE lk_profiles SET version=version+1,document='' WHERE member=? AND version=? AND shownHandle IS NULL AND shownDocument IS NULL AND document<>''",
      id,
      version,
    );
  } else {
    if (!current.shownHandle)
      return fail(409, "This profile is already hidden.");
    sql.exec(
      "UPDATE lk_profiles SET version=version+1,shownHandle=NULL,shownVersion=0,shownDocument=NULL WHERE member=? AND version=?",
      id,
      version,
    );
  }
  return first(sql, "SELECT changes() AS n").n === 1
    ? written(sql, id)
    : conflict();
}
