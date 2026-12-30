// Exercise the exact paired renderer against the original normaliser.
// Keep the test records outside the installed app and block external requests.
import { buildSync } from "../legacy/node_modules/esbuild/lib/main.js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import archive from "../boards/paired/social-archive.cjs";
const { chromium, webkit } = createRequire(import.meta.url)("playwright");
const [source, input] = process.argv.slice(2);
const dir = resolve(source, "src/lib");
const read = (path) => readFileSync(path, "utf8");
const original = read(resolve(dir, "share-catalogue-asset.ts"));
const { outputFiles } = buildSync({
  stdin: {
    contents: original + "\nexport {artworkVersions}",
    loader: "ts",
    resolveDir: dir,
  },
  bundle: true,
  format: "esm",
  platform: "browser",
  write: false,
});
const { artworkVersions, SHARE_CATALOGUE_ORIGIN: origin } = await import(
  "data:text/javascript;base64," +
    Buffer.from(outputFiles[0].contents).toString("base64")
);
const entry = {
  url: origin + "/campaign/fixture-only/cover.png",
  label: "First cover",
};
const note = {
  url: origin + "/campaign/fixture-only/second.png",
  label: "Second cover",
  note: "A different crop",
  sourceUrl: origin + "/campaign/fixture-only/notes",
};
const bad = [
  "https://example.org/campaign/fixture-only/cover.png",
  origin + "/other/cover.jpg",
  entry.url + "?q=1",
  entry.url + "#part",
  null,
];
const cases = [
  [],
  [entry],
  [entry, note],
  [
    ...bad.map((url) => ({ ...entry, url })),
    { ...note, sourceUrl: bad[0] },
    null,
    { ...entry, label: "" },
  ],
  Array.from({ length: 21 }, (_, i) => ({
    ...entry,
    label: "Cover " + (i + 1),
  })),
  [
    { ...entry, label: "<em>Literal</em>", note: "<img src=x>" },
    { ...note, label: "x".repeat(201) },
  ],
];
const { artworkFiles, artworkRevision } = await import(
  resolve(source, "src/lib/share-catalogue-asset.ts")
);
const rows = JSON.parse(read(resolve(input, "list.json")));
for (const x of rows) x.revision = await artworkRevision(x);
const gallery = JSON.parse(read(resolve(dir, "spin-share-20261127.json")));
assert(archive.available(source, gallery));
assert(
  !archive.available(
    source,
    gallery.filter((x) => x.id !== "composer-spin-arcade-fast-food"),
  ),
);
assert(!archive.available(input, gallery));
const render = read(
  new URL("../boards/paired/artwork-links.js", import.meta.url),
);
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    await p.route("**/*", (r) => r.abort());
    await p.setContent(
      "<form><select name=project></select><select name=category></select><select name=tag></select></form><main></main>",
    );
    await p.addScriptTag({
      content:
        `
 const parentEl=document.querySelector('main'),form=document.querySelector('form'),artworkLabel=s=>s
 let spinArchiveAvailable=true,teamEdits=[]
 function node(root,type,text){const el=document.createElement(type);if(text!==undefined)el.textContent=text;root.append(el);return el}
 ` + render,
    });
    for (const versions of cases) {
      const expected = artworkVersions(versions);
      const actual = await p.evaluate((versions) => {
        parentEl.replaceChildren();
        mountArtworkLinks(parentEl, {
          assetId: "fictional",
          category: "posters",
          project: "sample",
          tags: [],
          versions,
        });
        return artworkHistory(versions);
      }, versions);
      assert.deepEqual(actual, expected);
      const section = p.locator("[data-art-history]");
      assert.equal(await section.count(), expected.length ? 1 : 0);
      if (!expected.length) continue;
      await section.locator("summary").press("Enter");
      assert.equal(await section.locator("em,img").count(), 0);
      assert.deepEqual(
        await section.locator("li").evaluateAll((list) =>
          list.map((el) => ({
            label: el.firstElementChild.textContent,
            url: el.firstElementChild.href,
            note: el.querySelector("p")?.textContent ?? null,
            sourceUrl: el.querySelector("a:nth-of-type(2)")?.href ?? null,
          })),
        ),
        expected,
      );
      await p.keyboard.press(engine === webkit ? "Alt+Tab" : "Tab");
      assert(
        await p.evaluate(
          () =>
            document.activeElement ===
            document.querySelector("[data-art-history] a"),
        ),
      );
    }
    const sample = rows.find((x) => x.kitUrl?.endsWith(archive.archivePath));
    const negative = await p.evaluate(
      (x) => {
        parentEl.replaceChildren();
        spinArchiveAvailable = false;
        teamEdits = [
          { assetId: x.assetId, revision: x.revision, tags: ["current"] },
          { assetId: x.assetId, revision: "obsolete", tags: ["obsolete"] },
        ];
        mountArtworkLinks(parentEl, x);
        const out = [
          parentEl.textContent.includes("Open social kit"),
          !!parentEl.querySelector("[value=current]"),
          !!parentEl.querySelector("[value=obsolete]"),
        ];
        parentEl.replaceChildren();
        mountArtworkLinks(parentEl, { ...x, live: true });
        mountArtworkLinks(parentEl, { ...x, hiddenFromGallery: true });
        spinArchiveAvailable = true;
        return [...out, parentEl.childElementCount];
      },
      { ...sample, revision: "fixture" },
    );
    assert.deepEqual(negative, [false, true, false, 0]);
    for (let i = 0; i < rows.length; i += 120) {
      const subset = rows.slice(i, i + 120);
      const actual = await p.evaluate(
        (items) =>
          items.map((x) => {
            parentEl.replaceChildren();
            mountArtworkLinks(parentEl, x);
            return {
              sources: Array.from(
                parentEl.querySelectorAll("[data-art-sources] a"),
                (a) => a.href,
              ),
              formats: Array.from(
                parentEl.querySelectorAll("[data-art-formats] a"),
                (a) => [a.textContent, a.href],
              ),
            };
          }),
        subset,
      );
      const expected = subset.map((x) => {
        const files = artworkFiles(x);
        return {
          sources: [x.projectUrl, x.shareUrl, x.kitUrl, x.sourceUrl]
            .filter(Boolean)
            .map((u) => new URL(u).href),
          formats:
            files.length < 2
              ? []
              : files.map((file, index) => [
                  file.label +
                    (file.width && file.height
                      ? " · " + file.width + " × " + file.height
                      : ""),
                  "https://composer.loftwah.com/api/share-artwork-download?" +
                    new URLSearchParams({
                      id: x.assetId,
                      file: String(index),
                      revision: x.revision,
                    }),
                ]),
        };
      });
      assert.deepEqual(actual, expected);
    }
    console.log(
      "PASS",
      engine.name(),
      cases.length,
      "isolated history cases and",
      rows.length,
      "source link sets",
    );
  } finally {
    await b.close();
  }
}
