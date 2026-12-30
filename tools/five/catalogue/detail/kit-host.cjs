// Isolated Oyster with a restored archive. Keep the system clipboard untouched.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const rows = require(process.env.CATALOGUE);
const thumbs = require("../previews.json");
const rid = JSON.parse(
  fs.readFileSync(process.argv[2] + "/share/local.log"),
).active;
async function run(engine, width) {
  const browser = await engine.launch();
  try {
    const { page, f } = await require(process.env.SHARE_HOST).open(
      browser,
      rid,
    );
    assert.equal(new URL(page.url()).hostname, "127.0.0.1");
    await page.setViewportSize({ width, height: 844 });
    page.setDefaultTimeout(45000);
    page.on("pageerror", (e) => console.error(e.message.slice(0, 135)));
    await f.waitForSelector("#keep-view:enabled", { state: "attached" });
    await f.click("#see-archive");
    await f.selectOption("#scope", "files");
    await f.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (t) => {
            if (window.rejectCopy) throw Error("No clipboard");
            window.testCopy = t;
          },
        },
      }),
    );
    const { unzip } = await import("../../sheets/upstream/archive.mjs");
    const folder = process.argv[3];
    for (const id of [
      "woodhouse-art-1326",
      "composer-media-studio",
      "share-edition-liferaft-recover-one-sticker",
      "composer-spin-arcade-fast-food",
      "cloudflare-cost-audit-cover",
      "it-kept-working",
    ]) {
      const x = rows.find((r) => r.assetId === id);
      const search = f.locator(".gallery-controls [name=art]");
      await search.fill(id);
      await search.press("Enter");
      await f
        .locator("#artwork-" + id + " [data-artwork-open]")
        .first()
        .click();
      const d = f.locator("dialog[aria-label='Artwork review']");
      await d.getByText("Original files and post kit", { exact: true }).click();
      const button = d.locator("[data-kit]");
      const url = await d
        .locator("[data-files] a")
        .first()
        .getAttribute("href");
      assert.equal(new URL(url).searchParams.get("id"), id);
      const canonical = "https://composer.loftwah.com/share/artwork/" + id;
      const post = [
        x.title,
        x.caption || x.description,
        x.credit,
        x.sourceUrl,
        canonical,
      ]
        .filter(Boolean)
        .join("\n\n");
      await d.locator("[data-gallery-copy-post]").click();
      assert.equal(await f.evaluate(() => window.testCopy), post);
      async function download(b, name) {
        const pending = page.waitForEvent("download");
        await b.click();
        const file = await pending;
        assert.equal(file.suggestedFilename(), id + name);
        return fs.readFileSync(await file.path());
      }
      const text = await download(
        d.locator("[data-post-text]"),
        "-post-text.txt",
      );
      assert.equal(text.toString(), post + "\n\nImage alt text\n\n" + x.alt);
      const json = JSON.parse(
        await download(d.locator("[data-post-json]"), "-post-brief.json"),
      );
      assert.equal(json.artwork.downloadUrl, url);
      assert.equal(
        json.artwork.revision,
        new URL(url).searchParams.get("revision"),
      );
      assert.equal(json.caption, post);
      assert.equal(json.artwork.reuse, "unconfirmed");
      const external = !x.original.sha256;
      assert.equal(await button.isDisabled(), external);
      if (external) {
        const picker = d.locator("input[type=file]:not([data-preview-input])");
        await picker.setInputFiles({
          name: "wrong.png",
          mimeType: "image/png",
          buffer: Buffer.from("wrong"),
        });
        await button.click();
        await d.getByText(/does not match the original/).waitFor();
        await picker.setInputFiles(folder + "/" + id + ".png");
      }
      if (id === "it-kept-working") {
        await d.getByText("Bluesky draft", { exact: true }).click();
        await d.locator("[data-gallery-copy-bluesky]").click();
        assert.equal(
          await f.evaluate(() => window.testCopy),
          await d.locator("[data-gallery-bluesky-field]").inputValue(),
        );
      }
      const files = unzip(
        new Uint8Array(await download(button, "-post-package.zip")),
      );
      const manifest = JSON.parse(Buffer.from(files.get("provenance.json")));
      assert.match(manifest.note, /not checked/);
      assert.equal(manifest.revision, json.artwork.revision);
      assert.equal(files.size, 3);
      assert(text.equals(files.get("post-text.txt")));
      const image = files.get(manifest.artworkFile);
      assert.equal(
        createHash("sha256").update(image).digest("hex"),
        manifest.artworkSha256,
      );
      if (external) {
        const ref = unzip(
          new Uint8Array(fs.readFileSync(folder + "/" + id + ".zip")),
        );
        const original = JSON.parse(Buffer.from(ref.get("provenance.json")));
        assert.deepEqual(manifest, { ...original, note: manifest.note });
        assert(text.equals(ref.get("post-text.txt")));
        assert(Buffer.from(image).equals(ref.get(manifest.artworkFile)));
      } else assert.equal(manifest.artworkSha256, x.original.sha256);
      console.log("PASS", engine.name(), id);
      await d.locator("header button").first().click();
    }
  } finally {
    await browser.close();
  }
}
run(chromium, 1280)
  .then(() => run(webkit, 390))
  .catch((e) => {
    console.error(e.stack.slice(0, 680));
    process.exitCode = 1;
  });
