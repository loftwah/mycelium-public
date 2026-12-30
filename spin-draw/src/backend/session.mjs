import { readNames, orderText, splitTeams } from "./spin-order.mjs";
import { round } from "./round.mjs";

const invalid =
  "Open a Spin Draw file with the original names, order and turn number.";
const fail = (error) => ({ error, order: "" });

// Save the permutation, never rendered labels or the contents of the undo stack.
export function encode(sheet) {
  const { entries, error } = readNames(sheet.names);
  if (error) throw new Error(error);
  return JSON.stringify({
    format: "spin-draw/1",
    entries,
    teams: sheet.teams,
    picks: sheet.result.turns.map((name) => entries.indexOf(name)),
    cursor: sheet.cursor,
    stage: sheet.stage,
  });
}

export function restore(text) {
  if (typeof text !== "string" || text.length > 65536) return fail(invalid);
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return fail(invalid);
  }
  if (data?.format !== "spin-draw/1") return fail(invalid);
  const { entries, teams, picks, cursor, stage } = data;
  if (
    stage !== undefined &&
    (!stage ||
      typeof stage.title !== "string" ||
      stage.title.length > 48 ||
      /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(stage.title) ||
      ![0, 1, 2].includes(stage.ahead))
  )
    return fail(invalid);
  if (
    !Array.isArray(entries) ||
    entries.length > 160 ||
    !entries.every((name) => typeof name === "string" && name.length <= 56)
  )
    return fail(invalid);
  const names = entries.join("\n");
  const checked = readNames(names);
  if (
    !checked.entries ||
    checked.entries.length !== entries.length ||
    entries.some((n, i) => n !== checked.entries[i]) ||
    !Array.isArray(picks) ||
    picks.length !== entries.length ||
    new Set(picks).size !== entries.length ||
    picks.some((i) => !Number.isInteger(i) || i < 0 || i >= entries.length) ||
    !Number.isInteger(cursor) ||
    cursor < 0 ||
    cursor >= entries.length ||
    (teams !== undefined &&
      (!Number.isInteger(teams) ||
        teams < 2 ||
        teams > Math.min(12, entries.length) ||
        cursor !== 0))
  )
    return fail(invalid);
  const state = {
    entries,
    picks,
    teams: teams
      ? Array.from({ length: teams }, (_, i) => "Team " + (i + 1))
      : undefined,
  };
  const result = {
    turns: picks.map((i) => entries[i]),
    order: orderText(state),
    groups: teams ? splitTeams(state) : undefined,
  };
  return {
    sheet: {
      names,
      teams,
      result,
      cursor,
      stage: stage ? { title: stage.title, ahead: stage.ahead } : undefined,
    },
  };
}

// Each action consumes the supplied snapshot. Retrying with the same ticket is safe.
export function operate({ names, teams, ticket, action = "show" }) {
  let sheet;
  if (ticket !== undefined) {
    if (names !== undefined || teams !== undefined)
      return fail("Send a saved draw or a new list separately.");
    const loaded = restore(ticket);
    if (!loaded.sheet) return fail(invalid);
    sheet = loaded.sheet;
    if (action !== "show") {
      if (sheet.teams) return fail("Only a speaking order has turns.");
      const { cursor, result } = sheet;
      if (cursor === result.turns.length - 1)
        return fail("This is the last turn.");
      if (action === "next") sheet.cursor++;
      else if (action === "defer") {
        result.turns.push(result.turns.splice(cursor, 1)[0]);
        sheet = restore(encode(sheet)).sheet;
      } else return fail("Choose show, next or defer.");
    }
  } else {
    if (action !== "show" || names === undefined)
      return fail("Send names for a new draw or ticket to resume.");
    const result = round(names, teams);
    if (result.error) return fail(result.error);
    sheet = { names, teams, cursor: 0, result };
  }
  return {
    order: sheet.result.order,
    ticket: encode(sheet),
    speaker: sheet.teams ? undefined : sheet.result.turns[sheet.cursor],
  };
}
