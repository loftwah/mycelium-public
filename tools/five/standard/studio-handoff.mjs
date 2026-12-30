import { chromium, webkit, installations } from "./trial-host.mjs";
import host from "./preview-host.cjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const data = JSON.parse(readFileSync(process.argv[2]));
const release = (await installations()).find(
  (x) => x.installationId === "maestro-share",
).release.releaseId;
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    const touch = engine === webkit;
    const { page, f } = await host.open(b, release, touch);
    if (touch) await page.setViewportSize({ width: 390, height: 844 });
    await page.context().route("https://**/*", (r) => r.abort());
    await f.evaluate(() => {
      const before = document.body.innerHTML;
      for (const flags of [{ live: true }, { hiddenFromGallery: true }]) {
        window.mountArtworkDetail({ assetId: "private-test", ...flags });
        if (document.body.innerHTML !== before)
          throw Error("Private item exposed public actions");
      }
    });
    const press = (l) => (touch ? l.first().tap() : l.first().click());
    await f.selectOption("#scope", "files");
    for (const x of [
      data.find((i) => i.assetId === "woodhouse-art-1326"),
      data.find((i) => i.full),
    ]) {
      const id = x.assetId;
      const search = f.locator(".gallery-controls [name=art]");
      await search.fill(id);
      await search.press("Enter");
      await press(f.locator("#artwork-" + id + " [data-artwork-open]"));
      const dialog = f.locator("dialog[aria-label='Artwork review']");
      const studio = dialog.locator("details").filter({
        has: f.locator("summary", { hasText: "Use in Media Studio" }),
      });
      await press(studio.locator("summary"));
      const revision = createHash("sha256")
        .update(JSON.stringify(["artwork", id, x.revisionSource]))
        .digest("hex");
      const hash = "#composer-artwork=" + id + "&revision=" + revision;
      const link = (s, n) =>
        s.getByRole("link", { name: n, exact: true }).getAttribute("href");
      assert.equal(
        await link(dialog, "Make social sizes"),
        "https://media.loftwah.com/tools/images?task=social-sizes" + hash,
      );
      assert.equal(
        await link(studio, "Open in Studio Image Tools"),
        "https://media.loftwah.com/tools/images" + hash,
      );
      assert.equal(
        await link(studio, "Open Media Studio"),
        "https://composer.loftwah.com/media-studio/studio",
      );
      const field = studio.locator("[data-studio-asset-id]");
      if (x.full) assert.equal(await field.count(), 0);
      else {
        assert.equal(await field.inputValue(), id);
        await f.evaluate(() => {
          Object.defineProperty(navigator, "clipboard", {
            value: {
              writeText: async () => {
                throw Error("Denied");
              },
            },
            configurable: true,
          });
        });
        await press(studio.locator("[data-copy-studio-id]"));
        await studio.getByText("Copy the selected asset ID.").waitFor();
        assert(
          await field.evaluate(
            (e) => e.selectionStart === 0 && e.selectionEnd === e.value.length,
          ),
        );
        await f.evaluate(() => {
          navigator.clipboard.writeText = async (t) => {
            window.copied = t;
          };
        });
        await press(studio.locator("[data-copy-studio-id]"));
        assert.equal(await f.evaluate(() => window.copied), id);
      }
      assert(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1));
      const download = async (el, name) => {
        const pending = page.waitForEvent("download");
        await press(el);
        if (touch) {
          const prompt = page.getByText(
            "Save “" + name + "” from Maestro Share?",
            { exact: true },
          );
          if (
            await Promise.race([
              pending.then(() => false),
              prompt.waitFor().then(() => true),
            ])
          )
            await page.getByRole("button", { name: "Save", exact: true }).tap();
        }
        const d = await pending;
        assert.equal(d.suggestedFilename(), name);
        return readFileSync(await d.path());
      };
      const json = id + "-post-brief.json",
        txt = id + "-post-text.txt";
      const brief = await download(studio.locator("[data-studio-brief]"), json);
      const text = await download(studio.locator("[data-studio-text]"), txt);
      await press(
        dialog.getByText("Original files and post kit", { exact: true }),
      );
      assert(
        brief.equals(await download(dialog.locator("[data-post-json]"), json)),
      );
      assert(
        text.equals(await download(dialog.locator("[data-post-text]"), txt)),
      );
      assert(text.toString().includes(x.alt));
      console.log(
        "PASS",
        engine.name(),
        id,
        release,
        "Studio destinations, ID and both downloads",
      );
      await press(dialog.locator("header button"));
    }
  } finally {
    await b.close();
  }
}
