import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import assert from "node:assert/strict";
import { spinPresetById } from "../../spin/upstream/src/lib/spin-presets.mjs";
import { packArtwork } from "../../spin/upstream/src/lib/spin-dining.mjs";
const files = new Set(
  [...Object.keys(spinPresetById).filter((id) => id !== "custom"), "slots"].map(
    (id) => packArtwork(id),
  ),
);
export function invitations(ui) {
  const expected = JSON.parse(
    readFileSync(join(import.meta.dirname, "invitations.json")),
  );
  assert.deepEqual(files, new Set(Object.keys(expected)));
  const artworkRoot = process.env.MAESTRO_INVITATIONS || process.env.APP_COMPOSER;
  assert(
    artworkRoot,
    "Set APP_COMPOSER to the pinned Maestro checkout for Spin invitation artwork",
  );
  for (const path of files) {
    assert(
      /^\/(campaign\/spin\/[a-z]+|spin-brand\/packs)\/[a-z0-9-]+\.jpg$/.test(
        path,
      ),
      path,
    );
    const data = readFileSync(join(artworkRoot, "public", path));
    assert.equal(
      createHash("sha256").update(data).digest("hex"),
      expected[path],
      path,
    );
    const dest = join(ui, path);
    if (path === "/campaign/spin/arcade/fast-food.jpg") {
      assert(readFileSync(dest).equals(data));
      continue;
    }
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, data, { flag: "wx" });
  }
}
