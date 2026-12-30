import { chromium, webkit, url } from "../trial-host.mjs";
import desktop from "../desktop.cjs";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const id = JSON.parse(
  readFileSync(new URL("../recovery.json", import.meta.url)),
).Share.appId;
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    const { page } = await desktop.open(b);
    const address = new URL("/apps/tourtois/", url);
    const share = page
      .frameLocator('iframe[src*="/ui/maestro-share/"]')
      .first();
    const dialog = share.locator("dialog[open][aria-label='Artwork review']");
    const art = "it-kept-working";
    const params = { app: id, intent: "navigate" };
    address.search = new URLSearchParams({ ...params, artwork: art });
    await page.goto(address.href);
    const copy = dialog.locator("[data-gallery-copy]").first();
    await copy.waitFor();
    assert.equal(
      await copy.getAttribute("data-gallery-copy"),
      "https://composer.loftwah.com/share/artwork/" + art,
    );
    assert.equal(new URL(page.url()).search, "");
    console.log(engine.name(), "requested artwork opened");
    await page.reload();
    await page.waitForTimeout(1900);
    assert.equal(
      (await page.locator('iframe[src*="/ui/maestro-share/"]').count())
        ? await dialog.count()
        : 0,
      0,
    );
    console.log(engine.name(), "reload did not repeat");
    const picks = [
      "woodhouse-art-1326",
      "cloudflare-cost-audit-cover",
      "bogan-hustler-game-cover",
    ];
    address.search = new URLSearchParams({ ...params, board: picks.join(",") });
    await page.goto(address.href);
    const rows = share.locator("#board-list li[data-piece]");
    await rows.nth(2).waitFor();
    assert.deepEqual(
      await rows.evaluateAll((es) => es.map((e) => e.dataset.piece)),
      picks,
    );
    assert.equal(new URL(page.url()).search, "");
    console.log(engine.name(), "three picks in order");
    address.search = new URLSearchParams({
      ...params,
      artwork: art,
      board: "a,b",
    });
    await page.goto(address.href);
    await page.waitForTimeout(1600);
    assert.equal(new URL(page.url()).search, address.search);
    assert.equal(
      (await page.locator('iframe[src*="/ui/maestro-share/"]').count())
        ? await dialog.count()
        : 0,
      0,
    );
    console.log(engine.name(), "ambiguous request ignored");
  } finally {
    await b.close();
  }
}
