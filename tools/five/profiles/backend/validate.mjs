import {images} from './images.mjs';
// Linkarooie eb7bc26531f26f99416aa5dde55869b8bd2d2bbe, MIT © 2026 Dean Lofts.
// Original profile and tag checks and calendar dates run in both browser and SQL facet.
// Card, decoration and achievement checks adapted from src/member-profiles.ts,
// src/common.ts, src/profile.ts and src/achievements.ts. No provider data accepted.
import {
  profileConfiguration,
  profileFields,
} from "./profile-settings-fields.mjs";
import { tagCollection } from "./profile-tag-fields.mjs";
import { validAchievementDate } from "./achievement-date.mjs";

const icons = [
  "link",
  "book",
  "code",
  "music",
  "video",
  "game",
  "heart",
  "star",
];
const groups = ["", "Music", "Games", "Projects", "Writing", "Connect"];
const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export const documentLimit = 512 * 1024;
export const wireLimit = 80 * 1024;
export const partSize = 12000;
export const maxParts = 48;
const encoder = new TextEncoder();
export function fits(document) {
  return (
    typeof document === "string" &&
    document.length <= documentLimit &&
    encoder.encode(document).byteLength <= documentLimit
  );
}
export function single(document) {
  return (
    typeof document === "string" &&
    document.length < wireLimit &&
    encoder.encode(JSON.stringify(JSON.stringify({ document }))).byteLength <
      wireLimit - 512
  );
}
export function blank() {
  return {
    config: {
      title: "My profile",
      intro: "",
      theme: "midnight",
      layout: "profile",
      bluesky: "",
      ...Object.fromEntries(
        profileFields.map(({ key, default: value }) => [key, value]),
      ),
    },
    cards: [],
    tags: [],
    achievements: [],
  };
}
function exact(value, keys) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).length !== keys.length ||
    keys.some((k) => !Object.hasOwn(value, k))
  )
    throw Error("Check the profile file for missing or unsupported fields.");
}
function text(value, max, label, multi = false) {
  if (
    typeof value !== "string" ||
    value.length > max ||
    (multi
      ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/
      : /[\u0000-\u001f]/
    ).test(value)
  )
    throw Error("Check the " + label + ".");
  return value;
}
function destination(value) {
  const raw = text(value, 2048, "destination").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password ||
      parsed.href.length > 2048
    )
      throw Error();
    return parsed.href;
  } catch {
    throw Error("Use an HTTPS address without embedded credentials.");
  }
}
function titled(row, card) {
  const label = card ? "link" : "achievement";
  const title = text(row.title, 100, label + " title", card).trim();
  if (!title) throw Error("Give the " + label + " a title.");
  if (!icons.includes(row.icon))
    throw Error("Choose a supported " + label + " icon.");
  return {
    ...row,
    title,
    description: text(row.description, 240, label + " description", true),
    url: destination(row.url),
  };
}
function link(row) {
  exact(row, [
    "id",
    "title",
    "description",
    "url",
    "group",
    "icon",
    "pinned",
    "status",
  ]);
  if (typeof row.pinned !== "boolean" || !groups.includes(row.group))
    throw Error("Choose a supported link style and group.");
  return titled(row, true);
}
function achievement(row) {
  exact(row, ["id", "title", "description", "date", "url", "icon", "status"]);
  const date = text(row.date, 10, "achievement date").trim();
  if (!validAchievementDate(date))
    throw Error(
      "Use a year, YYYY-MM or a real YYYY-MM-DD date. Leave unknown dates blank.",
    );
  return { ...titled(row, false), date };
}
export function validate(profile) {
  const media=profile && Object.hasOwn(profile,"media") ? images(profile.media) : null;
  exact(profile, ["config", "cards", "tags", "achievements",...(media?["media"]:[])]);
  exact(profile.config, Object.keys(blank().config));
  const config = profileConfiguration(profile.config);
  const ids = new Set();
  function rows(key, max) {
    const values = profile[key];
    if (!Array.isArray(values) || values.length > max)
      throw Error("Keep up to " + max + " " + key + ".");
    return Array.from(values, (value) => {
      if (
        !value ||
        typeof value !== "object" ||
        Array.isArray(value) ||
        typeof value.id !== "string" ||
        !uuid.test(value.id) ||
        ids.has(value.id)
      )
        throw Error("Each item needs its own valid ID.");
      ids.add(value.id);
      const row = Object.hasOwn(value, "status")
        ? value
        : { ...value, status: "draft" };
      if (!["draft", "published", "hidden"].includes(row.status))
        throw Error("Choose draft, published or hidden visibility.");
      return row;
    });
  }
  const cards = rows("cards", 64).map(link);
  if (cards.filter((x) => x.pinned).length > 8)
    throw Error("Pin up to eight links.");
  const tags = tagCollection({
    version: 1,
    revision: 0,
    items: rows("tags", 12),
  }).items;
  const achievements = rows("achievements", 8).map(achievement);
  const result = { config, cards, tags, achievements, ...(media?{media}:{}) };
  if (!fits(JSON.stringify(result)))
    throw Object.assign(
      Error("The profile is too large. Remove a picture or shorten the text."),
      { status: 413 },
    );
  return result;
}
export function snapshot(profile) {
  const { config, cards, tags, achievements, media } = validate(profile);
  const shown = (row) => row.status === "published";
  return {
    config,
    ...(media?{media}:{}),
    cards: cards.filter(shown),
    tags: tags.filter(shown),
    achievements: achievements.filter(shown),
  };
}
