// Team owner edits affect this installation only. Never accept a client role.
export function curate(sql, caller, archive, write, input) {
  const who = caller?.actor;
  if (
    caller?.workflow !== undefined ||
    who?.kind !== "member" ||
    typeof who.memberId !== "string" ||
    !who.memberId.trim() ||
    !["owner", "member"].includes(caller.role)
  )
    return { status: 403 };
  const owner = caller.role === "owner";
  if (write && !owner) return { status: 403 };
  const rows = (q, ...args) => sql.exec(q, ...args).toArray();
  const exists = rows(
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='share_curation'",
  ).length;
  if (!write && !exists)
    return input.version
      ? { status: 409 }
      : { status: 200, owner, version: 0, items: [] };
  if (!exists) {
    sql.exec(
      "CREATE TABLE IF NOT EXISTS share_curation_clock(k INTEGER PRIMARY KEY,v INTEGER)",
    );
    sql.exec("INSERT OR IGNORE INTO share_curation_clock VALUES(1,0)");
    sql.exec(
      "CREATE TABLE IF NOT EXISTS share_curation(id TEXT PRIMARY KEY,revision TEXT,featured INTEGER,tags TEXT)",
    );
  }
  const version = rows("SELECT v FROM share_curation_clock WHERE k=1")[0].v;
  if (!write) {
    if (
      (input.after || input.version !== undefined) &&
      version !== input.version
    )
      return { status: 409 };
    const page = rows(
      "SELECT * FROM share_curation WHERE id>? ORDER BY id LIMIT 25",
      input.after ?? "",
    );
    const items = page
      .slice(0, 24)
      .filter((x) => owner || archive.get(x.id) === x.revision)
      .map((x) => ({ ...x, featured: !!x.featured, tags: JSON.parse(x.tags) }));
    return {
      status: 200,
      owner,
      items,
      version,
      ...(page.length > 24 ? { after: page[23].id } : {}),
    };
  }
  const { id, revision, featured, previous } = input;
  const tags = [...new Set(input.tags.map((t) => t.trim().toLowerCase()))];
  if (
    input.tags.length > 12 ||
    tags.some((t) => !/^[a-z0-9][a-z0-9 -]{0,47}$/.test(t))
  )
    return { status: 400 };
  const keep = featured || tags.length;
  if (keep && archive.get(id) !== revision) return { status: 404 };
  const expected = previous && [
    id,
    revision,
    +previous.featured,
    JSON.stringify(previous.tags),
  ];
  const changed = expected
    ? keep
      ? rows(
          "UPDATE share_curation SET featured=?,tags=? WHERE id=? AND revision=? AND featured=? AND tags=? RETURNING id",
          +featured,
          JSON.stringify(tags),
          ...expected,
        )
      : rows(
          "DELETE FROM share_curation WHERE id=? AND revision=? AND featured=? AND tags=? RETURNING id",
          ...expected,
        )
    : keep
      ? rows(
          "INSERT INTO share_curation VALUES(?,?,?,?) ON CONFLICT(id) DO NOTHING RETURNING id",
          id,
          revision,
          +featured,
          JSON.stringify(tags),
        )
      : [];
  if (!changed.length) return { status: 409 };
  sql.exec("UPDATE share_curation_clock SET v=v+1 WHERE k=1");
  return { status: 200 };
}
