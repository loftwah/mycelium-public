// Keep reactions private to one signed-in member. The archive edition supplies
// the authoritative revision for each visible ID. Never reuse a vote on new art.
export function reactions(sql, caller, archive, write, input) {
  const who = caller?.actor?.memberId;
  if (
    caller?.workflow !== undefined ||
    caller?.actor?.kind !== "member" ||
    !["owner", "member"].includes(caller.role) ||
    typeof who !== "string" ||
    !who.trim()
  )
    return { status: 403 };
  const { id, revision, action } = input;
  if ((write || action) && (!archive.has(id) || archive.get(id) !== revision))
    return { status: 409 };
  const rows = (query, ...args) => sql.exec(query, ...args).toArray();
  if (
    !rows(
      "SELECT 1 FROM sqlite_master WHERE type='table' AND name='art_votes_version'",
    ).length
  ) {
    if (!write)
      return action
        ? { status: 200, version: 0, item: null, liked: false }
        : { status: 200, version: 0, items: [] };
    sql.exec(
      "CREATE TABLE IF NOT EXISTS art_votes(member TEXT,id TEXT,revision TEXT,liked INTEGER,less INTEGER,PRIMARY KEY(member,id))",
    );
    sql.exec(
      "CREATE TABLE IF NOT EXISTS art_votes_version(member TEXT PRIMARY KEY,version INTEGER)",
    );
  }
  const version =
    rows("SELECT version FROM art_votes_version WHERE member=?", who)[0]
      ?.version ?? 0;
  if (
    (write || input.after || input.version !== undefined) &&
    input.version !== version
  )
    return { status: 409 };
  if (!write && action === "read") {
    const exists = rows(
      "SELECT 1 FROM sqlite_master WHERE type='table' AND name='art_notes'",
    ).length;
    const record =
      exists &&
      rows(
        "SELECT note,vote,quality FROM art_notes WHERE member=? AND id=? AND revision=?",
        who,
        id,
        revision,
      )[0];
    const current = rows(
      "SELECT liked FROM art_votes WHERE member=? AND id=? AND revision=?",
      who,
      id,
      revision,
    )[0];
    return {
      status: 200,
      version,
      item: record || null,
      liked: !!current?.liked,
    };
  }
  if (!write) {
    const page = rows(
      "SELECT id,revision,liked,less FROM art_votes WHERE member=? AND id>? ORDER BY id LIMIT 65",
      who,
      input.after ?? "",
    );
    const items = page
      .slice(0, 64)
      .filter((x) => archive.get(x.id) === x.revision)
      .map((x) => ({
        id: x.id,
        revision: x.revision,
        liked: !!x.liked,
        less: !!x.less,
      }));
    return {
      status: 200,
      version,
      items,
      ...(page.length > 64 ? { after: page[63].id } : {}),
    };
  }
  sql.exec(
    "CREATE TABLE IF NOT EXISTS art_notes(member TEXT,id TEXT,revision TEXT,note TEXT,vote TEXT,quality INTEGER,PRIMARY KEY(member,id,revision))",
  );
  sql.exec(
    "CREATE TABLE IF NOT EXISTS art_quick(member TEXT,id TEXT,revision TEXT,liked INTEGER,PRIMARY KEY(member,id,revision))",
  );
  const previous = rows(
    "SELECT liked,less FROM art_votes WHERE member=? AND id=? AND revision=?",
    who,
    id,
    revision,
  )[0];
  let { liked, less } = input,
    item = null;
  if (action === "save") {
    const explicit = rows(
      "SELECT liked FROM art_quick WHERE member=? AND id=? AND revision=?",
      who,
      id,
      revision,
    )[0];
    const existing = rows(
      "SELECT 1 FROM art_notes WHERE member=? AND id=? AND revision=?",
      who,
      id,
      revision,
    )[0];
    // Before the notes table existed a saved heart was always an explicit like.
    if (!existing && previous?.liked && !explicit)
      sql.exec(
        "INSERT OR REPLACE INTO art_quick VALUES(?,?,?,1)",
        who,
        id,
        revision,
      );
    liked = explicit
      ? !!explicit.liked
      : (!existing && !!previous?.liked) || input.vote === "up";
    less = !!previous?.less;
    item = {
      note: input.note.trim(),
      vote: input.vote,
      quality: input.quality,
    };
    sql.exec(
      "INSERT OR REPLACE INTO art_notes VALUES(?,?,?,?,?,?)",
      who,
      id,
      revision,
      item.note,
      item.vote,
      item.quality,
    );
  } else if (action === "remove") {
    sql.exec(
      "DELETE FROM art_notes WHERE member=? AND id=? AND revision=?",
      who,
      id,
      revision,
    );
    sql.exec(
      "DELETE FROM art_quick WHERE member=? AND id=? AND revision=?",
      who,
      id,
      revision,
    );
    liked = less = false;
  } else if (liked !== !!previous?.liked) {
    sql.exec(
      "INSERT OR REPLACE INTO art_quick VALUES(?,?,?,?)",
      who,
      id,
      revision,
      Number(liked),
    );
  }
  if (!liked && !less)
    sql.exec("DELETE FROM art_votes WHERE member=? AND id=?", who, id);
  else
    sql.exec(
      "INSERT OR REPLACE INTO art_votes VALUES(?,?,?,?,?)",
      who,
      id,
      revision,
      Number(liked),
      Number(less),
    );
  sql.exec(
    "INSERT OR REPLACE INTO art_votes_version VALUES(?,?)",
    who,
    version + 1,
  );
  return {
    status: 200,
    version: version + 1,
    ...(action ? { item, liked } : {}),
  };
}
