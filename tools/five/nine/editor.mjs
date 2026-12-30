// The embedded frame is not a public recipient URL. Adapt the four
// public link constructors. Keep actual browser origins for network checks.
import { buildSync } from "../legacy/node_modules/esbuild/lib/main.js";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import assert from "node:assert/strict";

const [root, out] = process.argv.slice(2).map((p) => resolve(p));
const path = join(root, "src/browser/share-experiences.ts");
const raw = readFileSync(path, "utf8");
const caption = "topNineCaption(snapshot, location.origin)";
const result = "new URL(location.pathname, location.origin)";
assert.equal(raw.split(caption).length, 4);
assert.equal(raw.split(result).length, 2);
let source = raw
  .replaceAll(
    caption,
    'topNineCaption(snapshot, "https://composer.loftwah.com")',
  )
  .replace(
    result,
    'game === "top-nine" ? new URL("https://composer.loftwah.com/top-nine") : ' +
      result,
  );
function patch(anchor, replacement) {
  assert.equal(source.split(anchor).length, 2, anchor);
  source = source.replace(anchor, () => replacement);
}
patch(
  "approvedCoverForSource, normaliseApprovedCovers,",
  "approvedAnarchCover, approvedOpenGoldbergCover, approvedCoverForSource, normaliseApprovedCovers,",
);
patch(
  'music.query.addEventListener("input", clearSearch);',
  readFileSync(new URL("finder.ts", import.meta.url), "utf8"),
);
patch(
  "function clearSearch() {",
  "function clearSearch() { cancelTimer(); matches.replaceChildren();",
);
patch(
  "      offerRecovery();\n    } finally {",
  `      if (music.status.textContent?.startsWith("Search didn’t come back.")) {
        failedLookup={run,host:wiki?"www.wikidata.org":"itunes.apple.com",message:music.status.textContent};
        explainRefusal();
      }
      offerRecovery();
    } finally {`,
);
patch("wikiBooks = false) {", "wikiBooks = false) { cancelTimer();");
patch(
  "target = Number(music.target.value);",
  "clearSearch(); target = Number(music.target.value);",
);
patch("if (!music.panel.open) {", "if (!music.panel.open) { clearSearch();");
patch(
  "function swapExhibits(from: number, to: number) {",
  "function swapExhibits(from: number, to: number) { clearSearch();",
);
patch(
  "const found = book",
  "const found = reviewed.find(p => p.cover.id === approvedCoverForSource(href)?.id)?.title ?? (book",
);
patch(
  "await lookupSpotifyTrackTitle(href, controller.signal);",
  "await lookupSpotifyTrackTitle(href, controller.signal));",
);
patch(
  "objects[slot].value = label;\n      refreshLinks();",
  "objects[slot].value = label;\n      if (!covers[slot]) void hangApprovedCover(slot, href);\n      refreshLinks();",
);
patch(
  'music.paste.value = "";\n    if (typed)',
  'music.paste.value = ""; clearSearch();\n    if (typed)',
);
patch(
  "function applyDraft(draft: NineDraft, deviceCovers?: readonly (DeviceCover | null)[]) {",
  "function applyDraft(draft: NineDraft, deviceCovers?: readonly (DeviceCover | null)[]) { clearSearch();",
);
patch(
  "selectSlot(index);\n    target = index;\n    markTarget();",
  "selectSlot(index);\n    clearSearch(); target = index;\n    markTarget();",
);
const fetchCover = source.slice(
  source.indexOf("const response = await fetch(approved.src"),
  source.indexOf("if (bytes.size !== approved.bytes)"),
);
assert(fetchCover.includes("await response.blob()"));
patch(
  fetchCover,
  `const encoded = /^data:(image[/](?:png|jpeg));base64,(.+)$/.exec(approved.src);
      if (!encoded || !applies()) return;
      const bytes = new Blob([Uint8Array.from(atob(encoded[2]), c => c.charCodeAt(0))], {type: encoded[1]});
      `,
);
const entry = readFileSync(join(out, "entry.ts"), "utf8");
const importLine = 'import { mountShareExperience } from "' + path + '";';
assert(entry.includes(importLine));
const run = entry.replace(importLine, "");
buildSync({
  stdin: {
    contents: source + "\n" + run,
    sourcefile: path,
    resolveDir: dirname(path),
    loader: "ts",
  },
  bundle: true,
  minify: true,
  platform: "browser",
  format: "esm",
  outfile: join(out, "client/bundle/bridge.js"),
});
