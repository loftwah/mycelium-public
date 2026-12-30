import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
function checkOriginals() {
  const root = join(import.meta.dirname, "originals");
  const files = Object.values(
    JSON.parse(readFileSync(join(import.meta.dirname, "images.json"))),
  );
  assert.equal(files.length, 6);
  assert.deepEqual(readdirSync(root).sort(), files.map((f) => f.name).sort());
  for (const file of files) {
    const b = readFileSync(join(root, file.name));
    assert.equal(b.length, file.bytes);
    assert.equal(createHash("sha256").update(b).digest("hex"), file.sha256);
  }
}
import { buildSync } from "../legacy/node_modules/esbuild/lib/main.js";
import { join } from "node:path";
export function campaigns() {
  checkOriginals();
  return (
    buildSync({
      entryPoints: [join(import.meta.dirname, "panel.ts")],
      bundle: true,
      format: "iife",
      platform: "browser",
      globalName: "shareCampaignPanel",
      target: "es2022",
      write: false,
      minify: true,
      nodePaths: [join(import.meta.dirname, "../share/node_modules")],
    }).outputFiles[0].text + "\nshareCampaignPanel.install(nav,items,sha);\n"
  );
}

// Resolve local representations after verifying the immutable catalogue.
// The archived record, revision and board/shortlist identities never change.
export function galleryOriginals(source, data, ui) {
  const manifest = JSON.parse(
    readFileSync(join(import.meta.dirname, "images.json")),
  );
  const preview = readFileSync(
    join(import.meta.dirname, "workshop-preview.jpg"),
  );
  const digest =
    "94628e2ef1486200ba9f2a671ba6136b473572aba9f5c0b1cd438730feab1834";
  assert.equal(createHash("sha256").update(preview).digest("hex"), digest);
  writeFileSync(join(ui, "workshop-preview.jpg"), preview);
  const paths = {};
  for (const [id, file] of Object.entries(manifest)) {
    const x = data.find((v) => v.assetId === id);
    assert(x && !x.full && x.thumb && !x.hiddenFromGallery);
    assert.equal(file.revision, x.revision);
    assert.equal(file.sha256, x.original.sha256);
    assert.match(file.name, /^[a-z0-9_-]+\.(webp|jpg|png)$/);
    const full = "./campaign-originals/" + file.name;
    paths[id] = { full };
    if (id === "it-kept-working") {
      assert.equal(
        x.previewUrl,
        "https://composer.loftwah.com/campaign/it-kept-working-20261204/preview.jpg",
      );
      paths[id].sheetPreview = "./workshop-preview.jpg";
      paths[id].sheetHash = digest;
    } else assert.equal(x.original.url, x.previewUrl);
  }
  const marker = "const items=new Map(data.map(x=>[x.assetId,x]))";
  assert.equal(source.split(marker).length, 2);
  return source.replace(
    marker,
    () =>
      marker +
      ";for(const [id,paths] of Object.entries(" +
      JSON.stringify(paths) +
      "))Object.assign(items.get(id),paths);",
  );
}
