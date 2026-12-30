export function parse(text) {
  if (typeof text !== "string" || text.length > 16000)
    throw Error("Use a list under 16,000 characters.");
  const ids = new Map(),
    rows = text
      .trim()
      .split(/\r?\n/)
      .filter((l) => l.trim());
  if (!rows.length || rows.length > 40) throw Error("Enter 1 to 40 releases.");
  const explicit = rows.some(line => line.split("|").length === 6);
  const byId = new Map();
  const parsed = rows.map((line, i) => {
    const fail = (reason) => {
      throw Error("Line " + (i + 1) + ". " + reason);
    };
    const fields = line.split("|").map((x) => x.trim());
    const [title, author, tag, address, source = "", identifier = String(i + 1)] = fields;
    if (
      fields.length < 4 ||
      fields.length > 6 ||
      !title ||
      !author ||
      !tag ||
      title.length > 70 ||
      author.length > 40 ||
      tag.length > 28 ||
      /[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(line)
    )
      fail(
        "Use title | maker | version | public URL | parent ID | release ID.",
      );
    const key = JSON.stringify([title, author, tag]);
    if (ids.has(key))
      fail("Give this release its own title, maker or version.");
    let url = "";
    if (address !== "-") {
      try {
        const u = new URL(address);
        if (
          u.protocol !== "https:" ||
          u.username ||
          u.password ||
          u.search ||
          u.hash ||
          u.port ||
          !u.hostname.includes(".") ||
          /\.(local|internal|localhost|\d+)$/.test(u.hostname) ||
          /\b(admin|private|_emdash|preview)\b/i.test(u.pathname)
        )
          throw Error();
        url = u.href;
      } catch {
        fail(
          "Use a public HTTPS address without credentials, query or fragment, or – to withdraw.".replace(
            "–",
            "-",
          ),
        );
      }
    }
    if (explicit && (fields.length !== 6 || !/^[1-9]\d{0,3}$/.test(identifier)))
      fail("Give every release an ID from 1 to 9999 in the last column.");
    if (byId.has(Number(identifier))) fail("Each release needs its own ID.");
    if (source && !/^[1-9]\d{0,3}$/.test(source)) fail("Use a release ID for the parent.");
    if (!explicit && Number(source) > i)
      fail("Point to an earlier line for the original release.");
    const row = {
      title,
      author,
      tag,
      url,
      id: Number(identifier),
      parent: Number(source) || null,
    };
    ids.set(key, row);
    byId.set(row.id,row);
    return row;
  });
  for (const row of parsed) {
    const visited = new Set([row.id]);
    let current = row;
    while (current.parent) {
      if (visited.has(current.parent)) throw Error("Release " + row.id + " leads back to itself. Check the parent IDs.");
      visited.add(current.parent);
      if (!byId.has(current.parent)) throw Error("Missing parent " + current.parent + ". Keep its credit and replace its URL with a dash.");
      current = byId.get(current.parent);
    }
  }
  if (encode(parsed).length > 16000)
    throw Error("The saved list would exceed 16,000 characters. Shorten the addresses or split the list.");
  return parsed;
}

export function encode(rows) {
  return rows.map(row => [row.title, row.author, row.tag, row.url || "-", row.parent || "", row.id].join(" | ")).join("\n");
}

// Follow validated IDs even if rows move or a parent link is withdrawn.
export function lineage(rows, id) {
  const byId = new Map(rows.map(row => [row.id, row]));
  const chain = [];
  let current = byId.get(id);
  while (current) {
    chain.unshift(current);
    current = byId.get(current.parent);
  }
  return chain;
}
export function descendants(rows, id) {
  return rows.filter(row => row.id !== id && lineage(rows, row.id).some(item => item.id === id));
}
