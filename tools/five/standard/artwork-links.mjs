import { chromium, webkit, installations } from "./trial-host.mjs";
import host from "./preview-host.cjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const [source, input] = process.argv.slice(2);
const { artworkLabel, artworkCategories } = await import(
  resolve(source, "src/lib/share-gallery.ts")
);
const { artworkFiles, artworkRevision } = await import(
  resolve(source, "src/lib/share-catalogue-asset.ts")
);
const data = JSON.parse(readFileSync(resolve(input, "list.json")));
const release = (await installations()).find(
  (r) => r.installationId === "maestro-share",
).release.releaseId;
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    const touch = engine === webkit;
    const { page, f } = await host.open(b, release, touch);
    if (touch) await page.setViewportSize({ width: 390, height: 844 });
    await page.context().route("https://**/*", (r) => r.abort());
    const press = (l) => (touch ? l.tap() : l.press("Enter"));
    const search = f.locator(".gallery-controls [name=art]");
    const dlg = f.locator("dialog[aria-label='Artwork review']");
    for (const [id, field] of [
      ["it-kept-working", "tag"],
      ["composer-spin-arcade-fast-food", "project"],
      ["woodhouse-art-1326", "category"],
    ]) {
      const x = data.find((row) => row.assetId === id);
      await f.selectOption("#scope", "files");
      await search.fill(id);
      await search.press("Enter");
      await press(f.locator("#artwork-" + id + " [data-artwork-open]").first());
      await dlg.waitFor();
      const files = artworkFiles(x);
      const formats = dlg.locator("[data-art-formats]");
      if (files.length > 1) {
        await press(formats.locator("summary"));
        await formats.locator("a").first().waitFor();
        const revision = await artworkRevision(x);
        assert.deepEqual(
          await formats
            .locator("a")
            .evaluateAll((els) => els.map((a) => [a.textContent, a.href])),
          files.map((file, i) => [
            file.label + " · " + file.width + " × " + file.height,
            "https://composer.loftwah.com/api/share-artwork-download?" +
              new URLSearchParams({ id, file: String(i), revision }),
          ]),
        );
      } else assert.equal(await formats.count(), 0);
      const sources = dlg.locator("[data-art-sources]");
      await press(sources.locator("summary"));
      await sources.locator("a").first().waitFor();
      assert.deepEqual(
        await sources
          .locator("a")
          .evaluateAll((els) =>
            els.map((a) => [a.textContent, a.href, a.target, a.rel]),
          ),
        [
          ["Visit project", x.projectUrl],
          ["Project share kit", x.shareUrl],
          ["Open social kit", x.kitUrl],
          ["Source record", x.sourceUrl],
        ]
          .filter(([, u]) => u)
          .map((pair) => [...pair, "_blank", "noopener noreferrer"]),
      );
      assert.equal(await dlg.locator("[data-art-history]").count(), 0);
      const tags = await dlg
        .locator("[data-art-facet=tag]")
        .evaluateAll((els) => els.map((el) => [el.value, el.innerText]));
      for (const t of x.tags)
        assert(
          tags.some(([key, label]) => key === t && label === artworkLabel(t)),
          t,
        );
      const value = field === "tag" ? "it-kept-working" : x[field];
      const button = dlg.locator(
        "[data-art-facet=" + field + '][value="' + value + '"]',
      );
      assert.equal(
        await button.textContent(),
        field === "category" ? artworkCategories[value] : artworkLabel(value),
      );
      assert(await dlg.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
      await press(button);
      await dlg.waitFor({ state: "hidden" });
      assert.equal(await search.inputValue(), "");
      assert.equal(await f.inputValue("#scope"), "all");
      assert.equal(
        await f.inputValue(".gallery-controls [name=" + field + "]"),
        value,
      );
      await f
        .locator("[data-artwork-grid] [data-artwork-id]")
        .first()
        .waitFor({ state: "visible" });
      const visible = await f
        .locator("[data-artwork-grid] [data-artwork-open]")
        .evaluateAll((els) =>
          els
            .filter((e) => e.closest("[data-artwork-id]").offsetWidth)
            .map((el) => el.closest("[id^=artwork-]").id.slice(8)),
        );
      assert(visible.length);
      for (const shown of visible) {
        const row = data.find((r) => r.assetId === shown);
        assert(
          field === "tag" ? row.tags.includes(value) : row[field] === value,
          shown,
        );
      }
      assert(
        await f.evaluate(() =>
          document.activeElement.matches("[data-artwork-open]"),
        ),
      );
      console.log("PASS", engine.name(), field, value, visible.length);
      await press(f.locator("button.gallery-active-filter").first());
    }
  } finally {
    await b.close();
  }
}
