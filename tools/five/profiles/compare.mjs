// Match by stable item identity. A move must never transfer an edit to a neighbour.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ids = (items) => items.map((row) => row.id);
const labels = {
  cards: "Card",
  tags: "Tag",
  achievements: "Achievement",
  avatar: "Portrait",
  banner: "Banner",
  shareImage: "Social preview",
  status: "Visibility",
  url: "Destination",
};
const label = (k) => labels[k] || k.charAt(0).toUpperCase() + k.slice(1);

export function compareDraft(base, local, remote) {
  const rows = [];
  function choice(title, original, mine, saved, kind = "text") {
    if (same(mine, saved) || same(original, saved)) return () => mine;
    const row = { title, mine, saved, kind, conflict: !same(original, mine) };
    rows.push(row);
    return (decisions) => {
      const side = decisions.get(row);
      if (row.conflict && side !== "mine" && side !== "saved")
        throw Error("Choose a version for each conflict.");
      return side === "mine" ? mine : saved;
    };
  }
  function fields(title, original, mine, saved, kind) {
    const keys = new Set([
      ...Object.keys(original),
      ...Object.keys(mine),
      ...Object.keys(saved),
    ]);
    const reads = Array.from(keys, (k) => [
      k,
      choice(title + " · " + label(k), original[k], mine[k], saved[k], kind),
    ]);
    return (decisions) =>
      Object.fromEntries(
        reads
          .map(([k, read]) => [k, read(decisions)])
          .filter(([, v]) => v !== undefined),
      );
  }
  const config = fields("Profile", base.config, local.config, remote.config);
  const media = fields(
    "Picture",
    base.media || {},
    local.media || {},
    remote.media || {},
    "image",
  );
  const lists = ["cards", "tags", "achievements"].map((key) => {
    const [old, mine, saved] = [base, local, remote].map(
      (p) => new Map(p[key].map((v) => [v.id, v])),
    );
    const keys = new Set([...old.keys(), ...mine.keys(), ...saved.keys()]);
    const values = new Map();
    for (const id of keys) {
      const a = old.get(id),
        b = mine.get(id),
        c = saved.get(id);
      const item = a || b || c;
      const title =
        label(key) + " · " + (item.title || item.label || item.name || id);
      const start = rows.length;
      values.set(
        id,
        a && b && c ? fields(title, a, b, c) : choice(title, a, b, c, "item"),
      );
      if (key === "cards" && a && b && c && rows.length > start) {
        rows[start].link = { mine: b, saved: c };
      }
    }
    // Compare relative order only among surviving common items. Insertions
    // from either editor keep their nearest surviving predecessor.
    const common = (id) => old.has(id) && mine.has(id) && saved.has(id);
    const [a, b, c] = [base, local, remote].map((p) =>
      ids(p[key]).filter(common),
    );
    const order = choice(label(key) + " order", a, b, c, "order");
    if (!same(a, c) && !same(b, c))
      rows.at(-1).names = new Map(
        base[key].map((v) => [v.id, v.title || v.label || v.name || v.id]),
      );
    return (decisions) => {
      const result = new Map(
        Array.from(values, ([id, read]) => [id, read(decisions)]),
      );
      const sequence = [...order(decisions)];
      for (const list of [local[key], remote[key]]) {
        let previous;
        for (const { id } of list) {
          if (!result.get(id)) continue;
          if (!sequence.includes(id))
            sequence.splice(
              previous === undefined ? 0 : sequence.indexOf(previous) + 1,
              0,
              id,
            );
          previous = id;
        }
      }
      return [key, sequence.map((id) => result.get(id))];
    };
  });
  return {
    rows,
    resolve(decisions = new Map()) {
      const pictures = media(decisions);
      return structuredClone({
        config: config(decisions),
        ...Object.fromEntries(lists.map((fn) => fn(decisions))),
        ...(Object.keys(pictures).length ? { media: pictures } : {}),
      });
    },
  };
}

export function describe(row, value) {
  if (value === undefined) return "Absent";
  if (row.kind === "order")
    return value.map((id, i) => i + 1 + ". " + row.names.get(id)).join("\n");
  if (row.kind === "item")
    return Object.entries(value)
      .filter(([k]) => k !== "id")
      .map(([k, v]) => label(k) + " · " + (v === "" ? "Empty" : String(v)))
      .join("\n");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return value === "" ? "Empty" : String(value);
}
