import { shareCalendarEntry } from "./share-calendar-entry.ts";

// The installation's role tells us nothing about the user's Maestro session.
export function destinations(x, canonical) {
  if (x.live || x.hiddenFromGallery) return null;
  const inspector = new URL("https://share.loftwah.com/");
  inspector.hash =
    "preview?" + new URLSearchParams({ page: canonical, image: x.previewUrl });
  const calendar =
    x.projectUrl && x.sourceUrl
      ? new URL(
          shareCalendarEntry(false, {
            assetId: x.assetId,
            revision: x.revision,
          }),
          canonical,
        ).href
      : null;
  return {
    inspector: inspector.href,
    calendar,
    related: new URL(
      "/share?" + new URLSearchParams({ related: x.assetId }),
      canonical,
    ).href,
    posts: new URL(
      "/share/previews/" + encodeURIComponent(x.assetId),
      canonical,
    ).href,
  };
}
