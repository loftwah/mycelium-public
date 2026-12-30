import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { url, key, chromium, webkit } from "../trial-host.mjs";
const share = JSON.parse(
  readFileSync(new URL("../recovery.json", import.meta.url)),
).Share;
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    for (const mode of ["artwork", "board", "ordinary"]) {
      const page = await b.newPage({
        reducedMotion: "reduce",
        viewport: { width: 1300, height: 950 },
      });
      page.setDefaultTimeout(10000);
      await page.route("**/*", (r) =>
        r.request().url().startsWith("blob:null/") ||
        new URL(r.request().url()).origin === url
          ? r.continue()
          : r.abort(),
      );
      const address = new URL("/apps/tourtois/", url);
      const picks = [
        "cloudflare-cost-audit-cover",
        "woodhouse-art-1326",
        "bogan-hustler-game-cover",
      ];
      const artwork = "it-kept-working";
      if (mode !== "ordinary")
        address.search = new URLSearchParams({
          app: share.appId,
          intent: "navigate",
          [mode]: mode === "artwork" ? artwork : picks.join(","),
        });
      await page.goto(address.href);
      const login = new URL(page.url());
      assert.equal(login.origin, url);
      assert.equal(login.pathname, "/login");
      assert.equal(login.search, address.search);
      const action = new URL(
        await page
          .locator('form[method="post"]')
          .first()
          .getAttribute("action"),
        login,
      );
      assert.equal(action.origin, url);
      assert.equal(action.pathname, "/login");
      assert.equal(action.search, address.search);
      try {
        await page.locator("input:visible").fill(key);
        await page.locator("input:visible").press("Enter");
      } catch {
        throw Error("Trial sign-in failed");
      }
      await page.waitForURL(
        (u) => u.origin === url && u.pathname === address.pathname,
      );
      const frame = page
        .frameLocator('iframe[src*="/ui/maestro-share/"]')
        .first();
      if (mode === "artwork") {
        const copy = frame
          .locator(
            "dialog[open][aria-label='Artwork review'] [data-gallery-copy]",
          )
          .first();
        await copy.waitFor();
        assert.equal(
          await copy.getAttribute("data-gallery-copy"),
          "https://composer.loftwah.com/share/artwork/" + artwork,
        );
      } else if (mode === "board") {
        const rows = frame.locator("#board-list li[data-piece]");
        await rows.nth(2).waitFor();
        assert.deepEqual(
          await rows.evaluateAll((es) => es.map((e) => e.dataset.piece)),
          picks,
        );
      } else {
        await page
          .getByRole("button", { name: "Maestro Share", exact: true })
          .first()
          .waitFor();
      }
      assert.equal(new URL(page.url()).search, "");
      await page.close();
      console.log(engine.name(), mode, "through trial sign-in passed");
    }
  } finally {
    await b.close();
  }
}
