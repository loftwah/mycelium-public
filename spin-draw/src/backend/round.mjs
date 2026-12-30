import { readNames, drawOrder, orderText, splitTeams } from "./spin-order.mjs";

export function round(names, teams) {
  if (typeof names !== "string" || names.length > 12000)
    return { error: "Keep the list under 12,001 characters.", order: "" };
  const { entries, error } = readNames(names);
  if (!entries) return { error, order: "" };
  if (
    teams !== undefined &&
    (!Number.isInteger(teams) ||
      teams < 2 ||
      teams > 12 ||
      teams > entries.length)
  )
    return {
      error: "Choose 2 to 12 teams, with at least one person in each.",
      order: "",
    };
  const state = drawOrder(
    {
      entries,
      picks: [],
      limit: entries.length,
      teams: teams
        ? Array.from({ length: teams }, (_, i) => "Team " + (i + 1))
        : undefined,
    },
    entries.length,
  );
  return {
    order: orderText(state),
    turns: state.picks.map((i) => entries[i]),
    groups: teams ? splitTeams(state) : undefined,
  };
}
