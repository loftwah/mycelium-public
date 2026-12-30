import { tickets } from "../catalogue/detail/destinations.test.mjs";
import { chromium, webkit, installations } from "./trial-host.mjs";
import host from "./preview-host.cjs";
import assert from "node:assert/strict";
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
    const activate = (l) => (touch ? l.tap() : l.press("Enter"));
    await f.selectOption("#scope", "files");
    for (const { assetId, routes, campaign } of [
      ...tickets.filter((t) => t.campaign),
      tickets.find((t) => !t.campaign && t.routes.calendar),
      tickets.find((t) => !t.routes.calendar),
    ]) {
      const search = f.locator(".gallery-controls [name=art]");
      await search.fill(assetId);
      await search.press("Enter");
      await activate(
        f.locator("#artwork-" + assetId + " [data-artwork-open]").first(),
      );
      const dialog = f.locator("dialog[aria-label='Artwork review']");
      await dialog.waitFor();
      for (const [name, expected] of [
        ["Inspect link preview", routes.inspector],
        ["Find similar", routes.related],
        ["Preview posts", routes.posts],
        ["Prepare in Share Calendar (invited access)", routes.calendar],
      ]) {
        const l = dialog.getByRole("link", { name, exact: true });
        if (!expected) {
          assert.equal(await l.count(), 0);
          continue;
        }
        assert.equal(await l.getAttribute("href"), expected);
        assert.equal(await l.getAttribute("rel"), "noopener noreferrer");
      }
      assert(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1));
      const kit = dialog.getByRole("button", {
        name: "Open campaign kit",
        exact: true,
      });
      if (!campaign) assert.equal(await kit.count(), 0);
      else {
        await activate(kit);
        await f.locator("#campaign-work").waitFor();
        assert.equal(await f.locator("#campaign-plan").inputValue(), campaign);
        await f.waitForFunction(
          () => document.querySelector("#campaign-picture")?.naturalWidth > 0,
        );
        assert((await f.locator("#campaign-text").inputValue()).length > 0);
        if (touch) await f.locator("#campaign-close").tap();
        else await page.keyboard.press("Escape");
        await f.locator("#campaign-room").waitFor({ state: "hidden" });
        await dialog.waitFor();
        await f.waitForFunction(
          () => document.activeElement?.textContent === "Open campaign kit",
        );
        assert(await kit.evaluate((k) => k === document.activeElement));
      }
      console.log(
        "PASS",
        engine.name(),
        assetId,
        campaign || "no kit",
        !!routes.calendar,
      );
      await activate(dialog.locator("header button").first());
    }
  } finally {
    await b.close();
  }
}
