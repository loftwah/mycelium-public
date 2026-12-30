import { chromium, webkit, installations } from "./trial-host.mjs";
import host from "./preview-host.cjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const [source, input] = process.argv.slice(2);
const { socialReview } = await import(
  resolve(source, "src/lib/decision-intelligence.ts")
);
const { artworkRevision } = await import(
  resolve(source, "src/lib/share-catalogue-asset.ts")
);
const items = JSON.parse(readFileSync(resolve(input, "list.json")));
const release = (await installations()).find(
  (r) => r.installationId === "maestro-share",
).release.releaseId;
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    const touch = engine === webkit;
    const { page, f } = await host.open(b, release, touch);
    if (touch) await page.setViewportSize({ width: 390, height: 844 });
    const press = (l) => (touch ? l.tap() : l.press("Enter"));
    await f.selectOption("#scope", "files");
    const search = f.locator(".gallery-controls [name=art]");
    for (const id of [
      "composer-workshop-01-manifesto",
      "cloudflare-cost-audit-cover",
      "composer-workshop-02-relay",
      "composer-workshop-01-manifesto",
    ]) {
      const item = items.find((i) => i.assetId === id);
      const revision = await artworkRevision(item);
      const expected = await socialReview(
        id,
        revision,
        item.thumbnailUrl,
        item,
      );
      await search.fill(id);
      await search.press("Enter");
      await press(f.locator("#artwork-" + id + " [data-artwork-open]").first());
      const dlg = f.locator("dialog[aria-label='Artwork review']");
      await dlg.waitFor();
      const section = dlg.locator("[data-saved-assessment]");
      assert.equal(await section.count(), expected ? 1 : 0, id);
      if (expected) {
        const heading = section.locator("summary");
        assert.equal(await heading.innerText(), "Clef review");
        await press(heading);
        await section.locator("strong").waitFor();
        assert.deepEqual(await section.locator("p").allTextContents(), [
          "Clef-flash rated the first impression in a social feed " +
            expected.score.toFixed(2) +
            " / 4. Suggested placement: " +
            expected.placement +
            ".",
          expected.fix + ". The saved assessment has no confidence estimate.",
          "Review snapshot " +
            expected.reviewedAt.slice(0, 10) +
            " UTC · " +
            expected.rubric +
            ".",
          "Source revision " + revision.slice(0, 12),
        ]);
        assert.equal(
          await section.locator("time").getAttribute("datetime"),
          expected.reviewedAt,
        );
        assert.equal(
          await section.locator("code").getAttribute("title"),
          revision,
        );
        assert(
          await section.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        );
        await press(heading);
        assert(!(await section.locator("strong").isVisible()));
      }
      await page.keyboard.press("Escape");
      await dlg.waitFor({ state: "hidden" });
      console.log("PASS", engine.name(), id, expected?.score ?? "no review");
    }
  } finally {
    await b.close();
  }
}
