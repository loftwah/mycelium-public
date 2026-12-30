import { join } from "node:path";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
export function buildReactions(backend, data) {
  copyFileSync(
    join(import.meta.dirname, "curation.mjs"),
    join(backend, "curation.mjs"),
  );
  const pairs = data
    .filter(
      (x) => !x.live && !x.hiddenFromGallery && !x.assetId.startsWith("live-"),
    )
    .map((x) => [x.assetId, x.revision]);
  assert(
    pairs.every(([id, rev]) => id.length <= 150 && /^[a-f0-9]{64}$/.test(rev)),
  );
  copyFileSync(
    join(import.meta.dirname, "reactions.mjs"),
    join(backend, "reactions.mjs"),
  );
  writeFileSync(
    join(backend, "archive-revisions.mjs"),
    "export const archiveRevisions=new Map(" + JSON.stringify(pairs) + ")",
  );
  const path = join(backend, "methods.ts");
  const src = readFileSync(path, "utf8");
  const insert = readFileSync(
    join(import.meta.dirname, "reactions.txt"),
    "utf8",
  );
  assert.equal(src.split("export const appBackend =").length, 2);
  assert.equal(src.split("    loadShelf: method(").length, 2);
  writeFileSync(
    path,
    src
      .replace(
        "export const appBackend =",
        insert + "\nexport const appBackend =",
      )
      .replace(
        "    loadShelf: method(",
        "    readCuration:curationMethod(false),\n    saveCuration:curationMethod(true),\n    readReactions:reactionMethod(false),\n    saveReaction:reactionMethod(true),\n    loadShelf: method(",
      ),
  );
}
