// One current snapshot and a previous version for the authenticated member.
// Keep a tombstone revision after removal so an old tab cannot recreate it.
export function execute(sql, caller, method, input) {
  const actor = caller?.actor;
  if (
    caller?.workflow !== undefined ||
    actor?.kind !== "member" ||
    !["member", "owner"].includes(caller.role) ||
    typeof actor.memberId !== "string" ||
    !actor.memberId.trim()
  )
    return { status: 403 };
  const id = actor.memberId;
  const read = method === "openDrawing",
    save = method === "saveDrawing";
  const stage = save && input?.action === "part";
  const commit = save && input?.action === "commit";
  const fetchPart = read && input?.index !== undefined;
  const discardPending = save && input?.action === "discard";
  const chunked = stage || commit || discardPending;
  const validPart = (n) => Number.isInteger(n) && n >= 0 && n < 467;
  if (
    chunked &&
    (!Number.isInteger(input.total) ||
      input.total < 2 ||
      input.total > 467 ||
      typeof input.transfer !== "string" ||
      !/^[a-f0-9-]{36}$/.test(input.transfer))
  )
    return { status: 400 };
  if (stage && (!validPart(input.index) || input.index >= input.total))
    return { status: 400 };
  if (
    fetchPart &&
    (!validPart(input.index) || !Number.isSafeInteger(input.version))
  )
    return { status: 400 };
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    (!read && !save && method !== "clearDrawing") ||
    Object.keys(input).sort().join(",") !==
      (fetchPart
        ? "index,previous,version"
        : stage
          ? "action,data,index,total,transfer,version"
          : commit || discardPending
            ? "action,total,transfer,version"
            : read
              ? "previous"
              : save
                ? "data,version"
                : "version") ||
    (read
      ? typeof input.previous !== "boolean"
      : !Number.isSafeInteger(input.version) ||
        input.version < 0 ||
        input.version >= Number.MAX_SAFE_INTEGER - 1)
  )
    return { status: 400 };
  if (
    save &&
    !commit &&
    !discardPending &&
    (typeof input.data !== "string" ||
      input.data.length < 4 ||
      input.data.length > 60000 ||
      input.data.length % 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(input.data))
  )
    return { status: 400 };
  const first = (q, ...args) => sql.exec(q, ...args).toArray()[0];
  const exists = first(
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='drawing_snapshots'",
  );
  const row =
    exists &&
    first(
      "SELECT version,current_data,prior_data FROM drawing_snapshots WHERE member=?",
      id,
    );
  const version = row?.version ?? 0;
  const ref = (token) => (token?.startsWith("@") ? token.slice(1) : null);
  if (read) {
    if (fetchPart && version !== input.version) return { status: 409 };
    const entry =
      (input.previous ? row?.prior_data : row?.current_data) ?? null;
    const transfer = ref(entry);
    const interrupted =
      !fetchPart &&
      !input.previous &&
      first(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='drawing_pending'",
      ) &&
      first("SELECT transfer,total FROM drawing_pending WHERE member=?", id);
    const response = {
      status: 200,
      version,
      previous: !!row?.prior_data,
      ...(interrupted ? { pending: true, unfinished: interrupted } : {}),
    };
    if (!transfer)
      return fetchPart ? { status: 409 } : { ...response, data: entry };
    const piece = first(
      "SELECT total,data FROM drawing_parts WHERE member=? AND transfer=? AND part=?",
      id,
      transfer,
      input.index ?? 0,
    );
    return piece ? { ...response, ...piece } : { ...response, status: 422 };
  }
  if (version !== input.version) return { status: 409 };
  if (!exists)
    sql.exec(
      "CREATE TABLE drawing_snapshots(member TEXT PRIMARY KEY, version INTEGER NOT NULL, current_data TEXT, prior_data TEXT)",
    );
  const discard = (token) => {
    if (token)
      sql.exec(
        "DELETE FROM drawing_parts WHERE member=? AND transfer=?",
        id,
        token,
      );
  };
  const { transfer, total, index, data } = input;
  if (stage && index === 0) {
    sql.exec(
      "CREATE TABLE IF NOT EXISTS drawing_parts(member TEXT,transfer TEXT,part INTEGER,total INTEGER,data TEXT,PRIMARY KEY(member,transfer,part))",
    );
    sql.exec(
      "CREATE TABLE IF NOT EXISTS drawing_pending(member TEXT PRIMARY KEY,transfer TEXT,total INTEGER,expires INTEGER)",
    );
  }
  const pending =
    first(
      "SELECT 1 FROM sqlite_master WHERE type='table' AND name='drawing_pending'",
    ) && first("SELECT * FROM drawing_pending WHERE member=?", id);
  function cancel() {
    if (!pending) return;
    discard(pending.transfer);
    sql.exec("DELETE FROM drawing_pending WHERE member=?", id);
  }
  if (chunked) {
    if ([ref(row?.current_data), ref(row?.prior_data)].includes(transfer))
      return { status: 409 };
    if (discardPending) {
      // Even expired parts may be removed. Never discard a replacement upload.
      if (!pending || pending.transfer !== transfer || pending.total !== total)
        return { status: 409 };
      cancel();
      return { status: 200, version };
    }
    if (
      stage &&
      index < total - 1 &&
      (data.length !== 60000 || data.includes("="))
    )
      return { status: 400 };
    if (stage && index === 0 && pending?.transfer !== transfer) {
      cancel();
      sql.exec(
        "INSERT INTO drawing_pending VALUES(?,?,?,?)",
        id,
        transfer,
        total,
        Date.now() + 1800000,
      );
    } else if (
      !pending ||
      pending.transfer !== transfer ||
      pending.total !== total ||
      pending.expires <= Date.now()
    )
      return { status: 409 };
    if (stage) {
      sql.exec(
        "INSERT OR IGNORE INTO drawing_parts VALUES(?,?,?,?,?)",
        id,
        transfer,
        index,
        total,
        data,
      );
      const stored = first(
        "SELECT data FROM drawing_parts WHERE member=? AND transfer=? AND part=?",
        id,
        transfer,
        index,
      );
      return stored.data === data ? { status: 200, version } : { status: 409 };
    }
    if (
      first(
        "SELECT COUNT(*) AS n FROM drawing_parts WHERE member=? AND transfer=?",
        id,
        transfer,
      ).n !== total
    )
      return { status: 409 };
  }
  const result = first(
    "INSERT INTO drawing_snapshots(member,version,current_data,prior_data) VALUES(?,?,?,NULL) ON CONFLICT(member) DO UPDATE SET version=excluded.version, prior_data=CASE WHEN excluded.current_data IS NULL THEN NULL ELSE drawing_snapshots.current_data END, current_data=excluded.current_data WHERE drawing_snapshots.version=? RETURNING version",
    id,
    version + 1,
    commit ? "@" + transfer : save ? input.data : null,
    version,
  );
  if (result) {
    if (commit) sql.exec("DELETE FROM drawing_pending WHERE member=?", id);
    else cancel();
    discard(ref(row?.prior_data));
    if (!save) discard(ref(row?.current_data));
  }
  return result
    ? {
        status: 200,
        version: result.version,
        previous: save && !!row?.current_data,
      }
    : { status: 409 };
}
