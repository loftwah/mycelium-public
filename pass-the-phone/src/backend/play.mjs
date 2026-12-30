import { drawOrder } from "./spin-order.mjs";
export const rule =
  "Each choice adds one point to the result in the same column. In a tie, the first answer among the leaders wins.";
const distinct = (values) =>
  new Set(values.map((x) => x.toLowerCase())).size === values.length;
export function read(mode, text) {
  if (typeof text !== "string" || text.length > 8192)
    return { error: "Keep the game under 8,193 characters." };
  const rows = text
    .split(/\r\n?|\n/)
    .map((s) => s.normalize("NFC").trim())
    .filter(Boolean);
  if (
    rows.some(
      (row) =>
        row.length > 256 ||
        /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(row),
    )
  )
    return { error: "Use readable lines up to 256 characters." };
  if (mode === "Quiz") {
    if (rows.length !== 4)
      return {
        error: "Enter one line of three results, then three questions.",
      };
    const cells = rows.map((row) => row.split("|").map((s) => s.trim()));
    for (const [i, row] of cells.entries()) {
      if (
        row.length !== (i ? 4 : 3) ||
        row.some((s) => !s || s.length > 72) ||
        !distinct(i ? row.slice(1) : row)
      )
        return {
          error:
            "Line " +
            (i + 1) +
            " needs " +
            (i
              ? "a question and three different choices."
              : "three different results.") +
            " Separate them with |. Use up to 72 characters each.",
        };
    }
    return { rows: cells };
  }
  if (mode === "Cards" && (rows.length < 5 || rows.length > 40))
    return { error: "Enter 5 to 40 prompts, one per line." };
  if (
    mode === "Bracket" &&
    (rows.length !== 8 || rows.some((s) => s.length > 56))
  )
    return { error: "Enter eight labels up to 56 characters, one per line." };
  if (!distinct(rows)) return { error: "Every line needs to be different." };
  return { rows };
}
export function score(rows, picks) {
  const points = [0, 0, 0];
  picks.forEach((i) => points[i]++);
  const top = Math.max(...points);
  const winner = picks.find((i) => points[i] === top);
  return {
    label: rows[0][winner],
    points,
    tie: points.filter((n) => n === top).length > 1,
  };
}
export function bracket(rows, picks) {
  const pool = [...rows];
  const history = [];
  for (const index of picks) {
    const pair = pool.splice(0, 2);
    history.push({ pair, winner: pair[index] });
    pool.push(pair[index]);
  }
  return {
    pair: pool.slice(0, 2),
    history,
    winner: pool.length === 1 ? pool[0] : undefined,
  };
}
export function deal(rows) {
  return drawOrder({ entries: rows, picks: [], limit: 5 }, 5).picks;
}
export function inspect(mode, text, picks = []) {
  const { rows, error } = read(mode, text);
  if (!rows) return { error };
  if (mode === "Cards") return { count: rows.length };
  const quiz = mode === "Quiz";
  if (
    !Array.isArray(picks) ||
    picks.length !== (quiz ? 3 : 7) ||
    picks.some((n) => !Number.isInteger(n) || n < 0 || n > (quiz ? 2 : 1))
  )
    return {
      error: quiz
        ? "Send three column numbers from 0 to 2."
        : "Send seven decisions, 0 for left or 1 for right.",
    };
  if (quiz) {
    const { label, points, tie } = score(rows, picks);
    return { winner: label, points, tie, rule };
  }
  return { winner: bracket(rows, picks).winner };
}

// A human-readable report omits unplayed entrants. Match it to the active
// pack, never infer missing names or split a label on " vs " or " → ".
export function resumeBracket(source, activePack) {
  if (typeof source !== "string" || source.length > 8192)
    throw Error("Choose a bracket under 8,193 characters.");
  const text = source.trim();
  if (!text) throw Error("Paste a saved bracket or a Share round report.");
  let file;
  try { file = JSON.parse(text); } catch { /* Older reports are plain text. */ }
  if (file !== undefined) {
    if (file?.format !== "bracket/1" || !Array.isArray(file.entries) ||
        file.entries.length !== 8 || !file.entries.every(s => typeof s === "string") ||
        !Array.isArray(file.picks) || file.picks.length < 1 || file.picks.length > 7 ||
        !file.picks.every(n => n === 0 || n === 1))
      throw Error("Use a saved bracket with eight names and one to seven picks.");
    const pack = file.entries.join("\n");
    const {rows} = read("Bracket", pack);
    if (!rows || !rows.every((s, i) => s === file.entries[i]))
      throw Error("Check the eight names in the saved bracket.");
    return {pack, picks: file.picks};
  }

  const {rows} = read("Bracket", activePack);
  const lines = text.split(/\r\n?|\n/);
  if (!rows || lines.length > 8) throw Error("Check the pack and the number of matches.");
  const picks = [];
  for (const line of lines.slice(0, 7)) {
    const {pair} = bracket(rows, picks);
    const side = pair.findIndex(name => line === pair.join(" vs ") + " → " + name);
    if (side < 0)
      throw Error("Match " + (picks.length + 1) + " differs. Use the original pack and check the report.");
    picks.push(side);
  }
  if (picks.length === 7 && lines[7] !== "Winner — " + bracket(rows, picks).winner)
    throw Error("The winner line is missing or disagrees with the final.");
  return {pack: activePack, picks};
}
