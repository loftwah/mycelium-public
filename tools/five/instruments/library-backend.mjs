// Private SP-16 state. A single revision protects named beats, settings and
// samples together. Only a complete transfer can replace a readable record.
export const stride = 32000,
  maxParts = Math.ceil((32 * 1024 * 1024) / 24000);
const conflict = { status: 409 },
  denied = { status: 403 },
  invalid = { status: 400 };
const first = (sql, q, ...args) => sql.exec(q, ...args).toArray()[0];
function init(sql) {
  sql.exec(
    "CREATE TABLE IF NOT EXISTS drum_library(member TEXT PRIMARY KEY,version INTEGER,enabled INTEGER)",
  );
  sql.exec(
    "CREATE TABLE IF NOT EXISTS drum_records(member TEXT,name TEXT,transfer TEXT,parts INTEGER,PRIMARY KEY(member,name))",
  );
  sql.exec(
    "CREATE TABLE IF NOT EXISTS drum_parts(member TEXT,transfer TEXT,part INTEGER,data TEXT,PRIMARY KEY(member,transfer,part))",
  );
  sql.exec(
    "CREATE TABLE IF NOT EXISTS drum_pending(member TEXT PRIMARY KEY,name TEXT,transfer TEXT,parts INTEGER,expires INTEGER)",
  );
}
function clearPending(sql, user) {
  sql.exec(
    "DELETE FROM drum_parts WHERE member=? AND transfer=(SELECT transfer FROM drum_pending WHERE member=?)",
    user,
    user,
  );
  sql.exec("DELETE FROM drum_pending WHERE member=?", user);
}
const validName = (k) =>
  typeof k === "string" &&
  /^(?:current|recovery|order|recent|finish|fav|stars|(?:beat|kit)\/[\s\S]{1,255}|user-[a-f0-9-]{36})$/.test(
    k,
  );
export function library(sql, caller, write, p, now = Date.now()) {
  const user = caller?.actor?.memberId;
  if (
    caller?.workflow !== undefined ||
    caller?.actor?.kind !== "member" ||
    !["member", "owner"].includes(caller.role) ||
    typeof user !== "string" ||
    !user.trim()
  )
    return denied;
  const { op, name, transfer, index, total, chunk } = p;
  if (
    !first(
      sql,
      "SELECT 1 FROM sqlite_master WHERE type='table' AND name='drum_library'",
    )
  ) {
    if (!write)
      return op === "state"
        ? { status: 200, revision: 0, enabled: false }
        : denied;
    if (op !== "enable" && op !== "beginCopy") return denied;
    init(sql);
  }
  const row = first(
    sql,
    "SELECT version,enabled FROM drum_library WHERE member=?",
    user,
  );
  const revision = row?.version ?? 0,
    enabled = !!row?.enabled;
  if (op === "state" && !write) return { status: 200, revision, enabled };
  if (p.revision !== revision) return conflict;
  if (!write) {
    if (!enabled) return denied;
    if (op === "list") {
      const names = sql
        .exec(
          "SELECT name FROM drum_records WHERE member=? ORDER BY name LIMIT 24 OFFSET ?",
          user,
          p.offset,
        )
        .toArray()
        .map((x) => x.name);
      return { status: 200, names, revision };
    }
    if (op !== "get" || !validName(name)) return invalid;
    const found = first(
      sql,
      "SELECT r.parts AS total,p.data AS chunk FROM drum_records r JOIN drum_parts p ON r.transfer=p.transfer AND r.member=p.member WHERE r.member=? AND r.name=? AND p.part=?",
      user,
      name,
      index,
    );
    return found
      ? { status: 200, ...found, revision }
      : { status: 404, revision };
  }
  function commit(active = enabled) {
    sql.exec(
      "INSERT OR REPLACE INTO drum_library VALUES(?,?,?)",
      user,
      revision + 1,
      Number(active),
    );
    return { status: 200, revision: revision + 1, enabled: active };
  }
  // Empty name holds the expected number of records. No readable names are
  // published until the complete copy is promoted in one synchronous handler.
  const ensureCopy = () =>
    sql.exec(
      "CREATE TABLE IF NOT EXISTS drum_copy(member TEXT,name TEXT,transfer TEXT,parts INTEGER,PRIMARY KEY(member,name),UNIQUE(member,transfer))",
    );
  const discardCopy = () => {
    ensureCopy();
    sql.exec(
      "DELETE FROM drum_parts WHERE member=? AND transfer IN (SELECT transfer FROM drum_copy WHERE member=? AND name!='')",
      user,
      user,
    );
    sql.exec("DELETE FROM drum_copy WHERE member=?", user);
  };
  if (op === "beginCopy") {
    if (enabled || !Number.isSafeInteger(p.count) || p.count < 0)
      return invalid;
    clearPending(sql, user);
    discardCopy();
    // Resuming an existing library never merges the temporary tab into it.
    if (first(sql, "SELECT 1 FROM drum_records WHERE member=? LIMIT 1", user))
      return commit(true);
    sql.exec("INSERT INTO drum_copy VALUES(?, '', '', ?)", user, p.count);
    return commit(false);
  }
  if (op === "enable" || op === "pause" || op === "erase") {
    clearPending(sql, user);
    discardCopy();
    if (op === "erase") {
      sql.exec("DELETE FROM drum_records WHERE member=?", user);
      sql.exec("DELETE FROM drum_parts WHERE member=?", user);
    }
    return commit(op === "enable");
  }
  if (!enabled) {
    ensureCopy();
    const marker = first(
      sql,
      "SELECT parts FROM drum_copy WHERE member=? AND name=''",
      user,
    );
    if (!marker) return denied;
    if (op === "finishCopy") {
      if (
        first(sql, "SELECT 1 FROM drum_pending WHERE member=?", user) ||
        first(
          sql,
          "SELECT COUNT(*) n FROM drum_copy WHERE member=? AND name!=''",
          user,
        ).n !== marker.parts ||
        first(sql, "SELECT 1 FROM drum_records WHERE member=? LIMIT 1", user)
      )
        return conflict;
      sql.exec(
        "INSERT INTO drum_records SELECT member,name,transfer,parts FROM drum_copy WHERE member=? AND name!=''",
        user,
      );
      sql.exec("DELETE FROM drum_copy WHERE member=?", user);
      return commit(true);
    }
    if (op !== "put" && op !== "commit") return denied;
    if (
      index === 0 &&
      first(
        sql,
        "SELECT 1 FROM drum_copy WHERE member=? AND (name=? OR transfer=?)",
        user,
        name,
        transfer,
      )
    )
      return conflict;
  }
  if (!validName(name)) return denied;
  const remove = () => {
    sql.exec(
      "DELETE FROM drum_parts WHERE member=? AND transfer=(SELECT transfer FROM drum_records WHERE member=? AND name=?)",
      user,
      user,
      name,
    );
    sql.exec("DELETE FROM drum_records WHERE member=? AND name=?", user, name);
  };
  if (op === "remove") {
    clearPending(sql, user);
    remove();
    return commit();
  }
  const pending = () =>
    first(sql, "SELECT * FROM drum_pending WHERE member=?", user);
  if (op === "put") {
    if (
      index >= total ||
      total > maxParts ||
      !chunk ||
      chunk.length > stride ||
      chunk.length % 4 ||
      !/^[a-zA-Z0-9+/]+={0,2}$/.test(chunk) ||
      (index < total - 1 && (chunk.length !== stride || chunk.includes("="))) ||
      index * stride + chunk.length > Math.ceil((32 * 1024 * 1024) / 3) * 4
    )
      return invalid;
    if (index === 0) {
      if (
        first(
          sql,
          "SELECT 1 FROM drum_records WHERE member=? AND transfer=?",
          user,
          transfer,
        )
      )
        return conflict;
      if (pending()?.transfer !== transfer) {
        clearPending(sql, user);
        sql.exec(
          "INSERT INTO drum_pending VALUES(?,?,?,?,?)",
          user,
          name,
          transfer,
          total,
          now + 1800000,
        );
      }
    }
  }
  const staged = pending();
  if (
    !staged ||
    staged.expires <= now ||
    staged.name !== name ||
    staged.transfer !== transfer ||
    staged.parts !== total
  )
    return conflict;
  if (op === "put") {
    sql.exec(
      "INSERT OR IGNORE INTO drum_parts VALUES(?,?,?,?)",
      user,
      transfer,
      index,
      chunk,
    );
    return first(
      sql,
      "SELECT data FROM drum_parts WHERE member=? AND transfer=? AND part=?",
      user,
      transfer,
      index,
    ).data === chunk
      ? { status: 200, revision }
      : conflict;
  }
  if (op !== "commit") return invalid;
  if (
    first(
      sql,
      "SELECT COUNT(*) AS n FROM drum_parts WHERE member=? AND transfer=?",
      user,
      transfer,
    ).n !== total
  )
    return conflict;
  if (enabled) remove();
  sql.exec(
    enabled
      ? "INSERT INTO drum_records VALUES(?,?,?,?)"
      : "INSERT INTO drum_copy VALUES(?,?,?,?)",
    user,
    name,
    transfer,
    total,
  );
  sql.exec("DELETE FROM drum_pending WHERE member=?", user);
  return commit();
}
