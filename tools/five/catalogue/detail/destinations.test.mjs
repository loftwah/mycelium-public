import { buildSync } from "../../legacy/node_modules/esbuild/lib/main.js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { destinations } from "./destinations.ts";
const [source, input] = process.argv.slice(2);
const library = resolve(source, "src/lib");
const { publicPageCanonical } = await import(
  resolve(library, "public-pages.mjs")
);
const { outputFiles } = buildSync({
  stdin: {
    contents: `
export { shareCalendarEntry } from "./share-calendar-entry.ts";
export { shareCampaigns, campaignPath } from "./share-campaigns.ts";
export { artworkRevision } from "./share-catalogue-asset.ts";
export { relatedArtworkHref } from "./share-gallery.ts";`,
    resolveDir: library,
  },
  bundle: true,
  format: "esm",
  platform: "browser",
  write: false,
});
const {
  shareCalendarEntry,
  shareCampaigns,
  campaignPath,
  artworkRevision,
  relatedArtworkHref,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(outputFiles[0].contents).toString("base64")
);
const data = JSON.parse(readFileSync(input));
export const tickets = [];
let count = 0;
const cases = [];
for (const row of data) {
  const assetId = row.assetId,
    revision = await artworkRevision(row);
  const canonical = publicPageCanonical("/share/artwork/" + assetId);
  const inspector = new URL("https://share.loftwah.com/");
  inspector.hash =
    "preview?" +
    new URLSearchParams({ page: canonical.href, image: row.previewUrl });
  const eligible = Boolean(row.projectUrl && row.sourceUrl);
  const campaign =
    eligible && shareCampaigns.find((c) => c.artworkId === assetId);
  const x = { ...row, revision };
  const url = "https://composer.loftwah.com/share/artwork/" + assetId;
  const routes = destinations(x, url);
  assert.deepEqual(
    routes,
    {
      inspector: inspector.href,
      posts: new URL(
        "/share/previews/" + encodeURIComponent(assetId),
        canonical,
      ).href,
      related: new URL(relatedArtworkHref(assetId), canonical).href,
      calendar: eligible
        ? new URL(shareCalendarEntry(false, { assetId, revision }), canonical)
            .href
        : null,
    },
    assetId,
  );
  for (const flag of ["live", "hiddenFromGallery"])
    assert.equal(destinations({ ...x, [flag]: true }, url), null);
  tickets.push({ assetId, routes, campaign: campaign?.id });
  if (eligible) count++;
  if (campaign) cases.push([assetId, campaignPath(campaign.id)]);
}
assert.deepEqual([data.length, count, cases.length], [3859, 190, 6]);
console.log(
  "PASS",
  data.length,
  "public routes,",
  count,
  "Calendar entries,",
  cases.length,
  "campaigns and both exclusion flags",
);
