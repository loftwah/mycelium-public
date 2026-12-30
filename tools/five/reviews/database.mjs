import { appendReviews, parseShelf, readReview } from "./rules.mjs";
import { visible } from "./archive.mjs";

const conflict = {
  status: 409,
  error: "The collection changed. Refresh saved lists and try again.",
};
const bad = {
  status: 400,
  error: "Check the file, artwork IDs and notes. No lists changed.",
};
export function reviews(sql, member, method, input) {
  const first = (query, ...params) => sql.exec(query, ...params).toArray()[0];
  const exists = first(
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='share_reviews'",
  );
  const row =
    exists &&
    first("SELECT version,boards FROM share_reviews WHERE member=?", member);
  const version = row?.version ?? 0;
  const current = row ? JSON.parse(row.boards) : [];
  if (method === "loadReviews")
    return { status: 200, version, boards: current };
  if (version !== input.version) return conflict;
  let next;
  try {
    if (method === "addReviews") {
      const extra = parseShelf(
        JSON.stringify({ version: 1, boards: input.boards }),
      );
      if (
        !extra.length ||
        extra.some((x) => x.ids.some((id) => !visible.has(id)))
      )
        return bad;
      next = appendReviews(current, extra);
    } else if (method === "removeReview") {
      const target = JSON.stringify(readReview(input.board));
      next = current.filter((x) => JSON.stringify(x) !== target);
      if (next.length !== current.length - 1) return conflict;
    } else return bad;
  } catch {
    return bad;
  }
  if (next.length === current.length)
    return { status: 200, version, boards: current };
  if (!exists)
    sql.exec(
      "CREATE TABLE share_reviews(member TEXT PRIMARY KEY, version INTEGER NOT NULL, boards TEXT NOT NULL)",
    );
  const changed = first(
    "INSERT INTO share_reviews(member,version,boards) VALUES(?,?,?) ON CONFLICT(member) DO UPDATE SET version=excluded.version, boards=excluded.boards WHERE share_reviews.version=? RETURNING version",
    member,
    version + 1,
    JSON.stringify(next),
    version,
  );
  return changed
    ? { status: 200, version: changed.version, boards: next }
    : conflict;
}
