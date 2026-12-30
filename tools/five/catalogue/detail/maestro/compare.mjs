import { GET } from "./src/pages/api/share-artwork-download.ts";
import {
  artworkRevision,
  publicShareArtwork,
} from "./src/lib/share-catalogue-asset.ts";
import { buildArtworkPackage } from "./src/lib/share-artwork-package.ts";
import { artworkPostText } from "./src/lib/share-artwork-post.ts";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const list = JSON.parse(readFileSync(process.env.CATALOGUE));
assert.equal(list.filter((x) => x.full).length, 21);
for (const x of list.filter((x) => x.full)) {
  const id = x.assetId;
  const { status, artwork } = await publicShareArtwork(id, {
    fetch: () => {
      throw Error("Unexpected request");
    },
  });
  assert.equal(status, 200);
  const revision = await artworkRevision(x);
  assert.equal(revision, await artworkRevision(artwork));
  const bytes = readFileSync(
    process.env.SRC + "/projects/share/bundle/" + x.full,
  );
  const url = new URL(
    "https://composer.loftwah.com/api/share-artwork-download?" +
      new URLSearchParams({ id, file: "kit", revision }),
  );
  const canonical = "https://composer.loftwah.com/share/artwork/" + id;
  const extension = x.original.url.split(".").pop();
  const ref = await buildArtworkPackage({
    assetId: id,
    revision,
    title: x.title,
    credit: x.credit,
    sourceUrl: x.sourceUrl,
    canonical,
    extension,
    postTextFile:
      artworkPostText(x, canonical) + "\n\nImage alt text\n\n" + x.alt,
    alt: x.alt,
    bytes,
  });
  for (const good of [true, false]) {
    const input = Buffer.from(bytes);
    if (!good) input[0] ^= 1;
    globalThis.fetch = async (u) => {
      assert.equal(u, x.original.url);
      return new Response(input, {
        headers: {
          "Content-Type": "image/" + (extension === "jpg" ? "jpeg" : extension),
          "Content-Length": String(input.length),
        },
      });
    };
    const res = await GET({ url, request: new Request(url) });
    assert.equal(res.status, good ? 200 : 502);
    if (good) assert(Buffer.from(await res.arrayBuffer()).equals(ref.archive));
  }
  console.log("PASS", id);
}
