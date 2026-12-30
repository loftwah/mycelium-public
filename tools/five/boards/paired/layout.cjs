// Run against the local Share installation with a fresh test account.
const { chromium, webkit } = require("playwright");
const fs = require("node:fs"),
  assert = require("node:assert/strict");
const rid = JSON.parse(fs.readFileSync(process.argv[2])).active;
async function run(engine) {
  const b = await engine.launch();
  try {
    const { page, f } = await require(process.env.SHARE_HOST).open(b, rid);
    assert.equal(new URL(page.url()).origin, "http://127.0.0.1:19625");
    page.setDefaultTimeout(9000);
    await f.waitForFunction(
      () => typeof window.receiveShareBoard === "function",
    );
    await f.evaluate(() => window.shareArchiveReady);
    const press = (s) => f.locator(s).press("Enter");
    const first = f.locator("[data-artwork-open]").first();
    const id = () => first.getAttribute("href");
    const original = await id();
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({ width, height: 850 });
      await f.evaluate(async () => {
        await document.fonts.ready;
        scrollTo(0, 0);
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
      });
      await first
        .locator("img")
        .first()
        .evaluate((i) => i.decode());
      const metrics = await f.evaluate(() => [
        innerWidth,
        document.documentElement.scrollWidth,
        document.querySelector(".gallery-grid").getBoundingClientRect().top,
        document.querySelector("[data-artwork-open]").getBoundingClientRect()
          .top,
        document.querySelector(".gallery-results").innerText,
      ]);
      console.log(engine.name(), width, metrics);
      if (process.env.LAYOUT_PROOF)
        await page.screenshot({
          path: process.env.LAYOUT_PROOF + "/" + engine.name() + width + ".png",
        });
      assert.equal(metrics[0], width);
      assert.equal(metrics[1], width);
      assert.match(metrics[4], /3,859 pieces/);
      const reference = engine === chromium ? [343, 386] : [326, 373];
      const target =
        width === 320 ? 505 : reference[width === 1280 ? 0 : 1] + 12;
      assert(metrics[2] <= target && metrics[3] <= target);
      await press(".gallery-tools-link");
      assert(
        await f
          .locator("#back-to-artwork")
          .evaluate(
            (e) =>
              document.activeElement === e &&
              e.getBoundingClientRect().top < innerHeight,
          ),
      );
      await press("#back-to-artwork");
      assert(
        await first.evaluate(
          (e) =>
            document.activeElement === e &&
            e.getBoundingClientRect().top < innerHeight,
        ),
      );
    }
    await first.press("Enter");
    await f.locator(".proof[open]").waitFor();
    await press(".proof header button");
    await f.locator(".proof[open]").waitFor({ state: "detached" });
    await press("#next");
    assert.notEqual(await id(), original);
    assert(await first.evaluate((e) => document.activeElement === e));
    await press("#back");
    assert.equal(await id(), original);
    const summary = ".gallery-filter-menu summary";
    await press(summary);
    await f.selectOption("#gallery-project", { index: 1 });
    await f.waitForFunction(() =>
      document
        .querySelector(".gallery-filter-menu summary")
        .textContent.includes("(1)"),
    );
    await f.selectOption("#gallery-category", { index: 1 });
    await f.waitForFunction(() =>
      document
        .querySelector(".gallery-filter-menu summary")
        .textContent.includes("(2)"),
    );
    await press(summary);
    await f
      .locator(".gallery-results")
      .getByText("Clear filters", { exact: true })
      .press("Enter");
    assert.equal((await f.innerText(summary)).trim(), "Filters");
    assert.equal(await id(), original);
    console.log(
      "PASS",
      engine.name(),
      rid,
      "tools, focus, artwork, next, previous, filters and clear",
    );
  } finally {
    await b.close();
  }
}
run(chromium)
  .then(() => run(webkit))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
