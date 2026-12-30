import { readNames } from "./spin-order.mjs";
import { restore } from "./session.mjs";

// Positions refer to the displayed order. Preserve the current person when
// moving a different act. A withdrawal hands the mic to the next person.
export function editLineup(sheet, { index, label, position, remove = false }) {
  if (!sheet.result?.turns || sheet.teams)
    return { error: "Choose a speaking order to change the line-up." };
  const { turns } = sheet.result;
  if (!Number.isInteger(index) || index < 0 || index > turns.length)
    return { error: "Choose someone in the line-up." };
  const adding = index === turns.length;
  const next = [...turns];
  const entries = readNames(sheet.names).entries;
  const original = entries.indexOf(turns[index]);
  const current = turns[sheet.cursor];
  let speaker = current;
  if (remove) {
    if (adding || next.length <= 2)
      return { error: "Keep at least two names in the draw." };
    next.splice(index, 1);
    entries.splice(original, 1);
    if (index === sheet.cursor) speaker = next[index] ?? next.at(-1);
  } else {
    const name = typeof label === "string" && label.trim().normalize("NFC");
    if (!name || /[\r\n]/.test(name)) return { error: "Enter one name." };
    if (adding && next.length >= 160)
      return { error: "The draw already has 160 names." };
    if (
      !Number.isInteger(position) ||
      position < 0 ||
      position >= next.length + Number(adding)
    )
      return { error: "Choose a position in the line-up." };
    if (!adding) next.splice(index, 1);
    next.splice(position, 0, name);
    if (adding) entries.push(name);
    else entries[original] = name;
    if (index === sheet.cursor) speaker = name;
  }
  const { error } = readNames(next.join("\n"));
  if (error) return { error };
  return restore(
    JSON.stringify({
      format: "spin-draw/1",
      entries,
      picks: next.map((n) => entries.indexOf(n)),
      cursor: next.indexOf(speaker),
      stage: sheet.stage,
    }),
  );
}
