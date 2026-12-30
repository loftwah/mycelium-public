export function parse(text) {
  if (typeof text !== "string" || text.length > 8192)
    return { error: "Keep the pack under 8,193 characters." };
  const rows = [];
  for (const [i, line] of text.split(/\r\n?|\n/).entries()) {
    if (!line.trim()) continue;
    const fields = line
      .split(line.includes("\t") ? "\t" : "|")
      .map((s) => s.trim().normalize("NFC"));
    if (fields.length === 2) fields.unshift("Which would you pick?");
    const [question, a, b] = fields;
    const where = "Line " + (i + 1);
    if (
      fields.length !== 3 ||
      fields.some(
        (cell) =>
          !cell || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(cell),
      )
    )
      return {
        error:
          where +
          " needs two choices separated by | or a tab. Add a question before them if you like.",
      };
    if (question.length > 72 || Math.max(a.length, b.length) > 45)
      return {
        error:
          where +
          " is too long. Allow 72 characters for the question and 45 for each choice.",
      };
    if (a.toLowerCase() === b.toLowerCase())
      return { error: where + " needs two different choices." };
    if (rows.length === 11)
      return { error: where + " exceeds the limit of 11 pairs." };
    rows.push(fields);
  }
  if (![5, 9, 11].includes(rows.length))
    return { error: "Enter 5, 9 or 11 pairs. You have " + rows.length + "." };
  return { rows };
}
export function validate(pack) {
  const { rows, error } = parse(pack);
  return rows
    ? { valid: true, count: rows.length }
    : { valid: false, count: 0, error };
}
export function share(rows) {
  return rows.map((row) => row.join("\t")).join("\n");
}

// Preserve the question and its choices together. Export never reads answers.
export function shufflePack(rows, random = Math.random) {
  const order = rows.map(([q, a, b]) => random() < .5 ? [q,b,a] : [q,a,b]);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i],order[j]] = [order[j],order[i]];
  }
  return share(order);
}
