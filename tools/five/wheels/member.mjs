// One versioned row per copy. The host supplies the member identity.
const text = (s, n) =>
  typeof s === "string" &&
  s.length <= n &&
  !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(s);
const shape = (o, s) =>
  o &&
  typeof o === "object" &&
  !Array.isArray(o) &&
  Object.keys(o).sort().join(" ") === s;
const set = (a, n) =>
  Array.isArray(a) &&
  a.length <= n &&
  a.every((v) => text(v, 100)) &&
  new Set(a).size === a.length;
function parse(record) {
  if (
    typeof record !== "string" ||
    new TextEncoder().encode(record).length > 48000
  )
    return;
  let v;
  try {
    v = JSON.parse(record);
  } catch {
    return;
  }
  if (
    !shape(v, "area format preferences wheel") ||
    v.format !== "maestro.spin-draft/1" ||
    !(v.area === null || text(v.area, 80))
  )
    return;
  const p = v.preferences,
    w = v.wheel;
  if (
    p !== null &&
    !(
      shape(p, "favourites recent tastes") &&
      set(p.favourites, 180) &&
      set(p.recent, 8) &&
      set(p.tastes, 80)
    )
  )
    return;
  if (
    !shape(w, "bestOf choices preset question") ||
    !text(w.question, 100) ||
    !text(w.preset, 100) ||
    typeof w.bestOf !== "string" ||
    !/^(0|[13579]|1[13579]|21)$/.test(w.bestOf)
  )
    return;
  if (
    !Array.isArray(w.choices) ||
    w.choices.length > 160 ||
    !w.choices.every(
      (c) =>
        shape(c, "enabled label") &&
        text(c.label, 56) &&
        typeof c.enabled === "boolean",
    )
  )
    return;
  return v;
}
export function memberWheel(sql, caller, method, input) {
  const actor = caller?.actor;
  if (
    caller?.workflow !== undefined ||
    actor?.kind !== "member" ||
    !actor.memberId ||
    !["owner", "member"].includes(caller.role)
  )
    return { status: 403 };
  const member = actor.memberId;
  const rows = (q, ...args) => sql.exec(q, ...args).toArray();
  if (["getRecovery", "saveRecovery", "clearRecovery"].includes(method)) {
    const { record, revision } = input;
    const present = rows(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='spin_recovery_v1'",
    ).length;
    if (method === "getRecovery") {
      const row =
        present &&
        rows(
          "SELECT revision,record FROM spin_recovery_v1 WHERE member=?",
          member,
        )[0];
      return row ? { status: 200, ...row } : { status: 404 };
    }
    if (method === "clearRecovery") {
      const removed =
        present &&
        rows(
          "DELETE FROM spin_recovery_v1 WHERE member=? AND revision=? RETURNING revision",
          member,
          revision,
        ).length;
      return { status: removed ? 200 : 409 };
    }
    const v = parse(record);
    if (!v || v.area !== null || v.preferences !== null) return { status: 400 };
    const next = crypto.randomUUID();
    if (!present)
      sql.exec(
        "CREATE TABLE IF NOT EXISTS spin_recovery_v1 (member TEXT PRIMARY KEY, revision TEXT NOT NULL, record TEXT NOT NULL)",
      );
    const saved =
      revision === null
        ? rows(
            "INSERT INTO spin_recovery_v1(member,revision,record) VALUES (?,?,?) ON CONFLICT(member) DO NOTHING RETURNING revision",
            member,
            next,
            record,
          )
        : rows(
            "UPDATE spin_recovery_v1 SET revision=?,record=? WHERE member=? AND revision=? RETURNING revision",
            next,
            record,
            member,
            revision,
          );
    return saved.length ? { status: 200, revision: next } : { status: 409 };
  }
  const table = "spin_member_wheels_v1";
  const exists = () =>
    rows("SELECT name FROM sqlite_master WHERE type='table' AND name=?", table)
      .length > 0;
  if (method === "myWheels") {
    const items = exists()
      ? rows(
          "SELECT id,revision,title FROM spin_member_wheels_v1 WHERE member=? ORDER BY rowid DESC LIMIT 24",
          member,
        )
      : [];
    return { status: 200, items };
  }
  const { id, revision, record } = input;
  if (method === "openWheel") {
    if (!exists()) return { status: 404 };
    const row = rows(
      "SELECT revision,record FROM spin_member_wheels_v1 WHERE member=? AND id=?",
      member,
      id,
    )[0];
    return row ? { status: 200, id, ...row } : { status: 404 };
  }
  if (method === "removeWheel") {
    if (!exists()) return { status: 409 };
    const removed = rows(
      "DELETE FROM spin_member_wheels_v1 WHERE member=? AND id=? AND revision=? RETURNING id",
      member,
      id,
      revision,
    );
    return { status: removed.length ? 200 : 409 };
  }
  if (method !== "storeWheel" || !!id !== !!revision) return { status: 400 };
  const v = parse(record);
  if (!v) return { status: 400 };
  const title = v.wheel.question.trim() || "Untitled draft";
  const next = crypto.randomUUID();
  if (id) {
    if (!exists()) return { status: 409 };
    const updated = rows(
      "UPDATE spin_member_wheels_v1 SET record=?,title=?,revision=? WHERE member=? AND id=? AND revision=? RETURNING id",
      record,
      title,
      next,
      member,
      id,
      revision,
    );
    return updated.length
      ? { status: 200, id, revision: next }
      : { status: 409 };
  }
  sql.exec(
    "CREATE TABLE IF NOT EXISTS spin_member_wheels_v1 (member TEXT NOT NULL, id TEXT NOT NULL, revision TEXT NOT NULL, title TEXT NOT NULL, record TEXT NOT NULL, PRIMARY KEY(member,id))",
  );
  const key = crypto.randomUUID();
  const added = rows(
    "INSERT INTO spin_member_wheels_v1(member,id,revision,title,record) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM spin_member_wheels_v1 WHERE member=?)<24 RETURNING id",
    member,
    key,
    next,
    title,
    record,
    member,
  );
  return added.length
    ? { status: 200, id: key, revision: next }
    : { status: 422 };
}
