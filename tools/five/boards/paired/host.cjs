// Run against the signed-in isolated dashboard only. No synthetic launch events.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const previews = require("../../catalogue/previews.json");
const crypto = require("node:crypto");
async function run(engine, mode, n) {
  const b = await engine.launch();
  try {
    const { page } = await require(process.env.SHELL_HOST).open(b);
    assert.equal(new URL(page.url()).origin, "http://127.0.0.1:19625");
    page.setDefaultTimeout(12000);
    await page.waitForTimeout(1300);
    await page
      .getByRole("button", { name: "Maestro Share", exact: true })
      .first()
      .click();
    const frame = (app) =>
      page.frameLocator('iframe[src*="/ui/maestro-' + app + '/"]').first();
    const s = frame("share"),
      r = frame("spin");
    const ids = [
      "composer-spin-arcade-fast-food",
      "woodhouse-art-1326",
      "composer-media-studio",
      "share-edition-liferaft-recover-one-sticker",
    ].slice(0, n);
    await s.locator("#see-archive").click();
    await s.locator("#scope").selectOption("files");
    for (const id of ids) {
      const search = s.locator(".gallery-controls [name=art]");
      await search.fill(id);
      await search.press("Enter");
      await s.locator("#artwork-" + id + " .save-pick").click();
    }
    await s.locator("#open-board").click();
    const link = await s.locator("#board-url").inputValue();
    assert.deepEqual(new URL(link).searchParams.get("board").split(","), ids);
    console.log("Share ready", await s.locator("#board-routes").isVisible());
    await s.locator("#board-open-" + mode).click();
    console.log("Sent", mode, ids.length);
    if (process.argv[5] === "denied") {
      await r.getByText(/Board unavailable.*Allow Board preview from Maestro Share/).waitFor();
      assert.equal(await r.locator("#board-review").isVisible(), false);
      assert.equal(await r.locator("nav[data-board-choices]").count(), 0);
      console.log("PASS refused board left setup intact");
      return;
    }
    await r.locator("#board-review[open]").waitFor();
    assert.equal(
      await r.locator("#board-apply").textContent(),
      mode === "wheel" ? "Use on wheel" : "Use in Slots",
    );
    const protect = process.argv[5] === "protect";
    if (protect) await r.locator("#board-rounds").selectOption("3");
    await r.locator("#board-apply").click();
    const nav = r.locator("nav[data-board-choices]");
    assert.equal(await nav.locator("a").first().getAttribute("href"), link);
    assert.equal(await nav.locator("img").count(), n);
    for (const [i, id] of ids.entries()) {
      const img = nav.locator("img").nth(i);
      await img.evaluate((el) => el.decode());
      const row = previews.find((x) => x.id === id);
      if (row)
        assert.equal(
          crypto
            .createHash("sha256")
            .update(
              Buffer.from(
                (await img.getAttribute("src")).split(",")[1],
                "base64",
              ),
            )
            .digest("hex"),
          row.sha,
        );
    }
    await r.locator("[data-spin-now]").first().click();
    if (protect) {
      await r.locator("#checkpoint").getByText("Save series").waitFor();
      const key = await r.locator("[data-commitment]").first().textContent();
      assert(key);
      await page
        .getByRole("button", { name: "Maestro Share", exact: true })
        .first()
        .click();
      await s
        .locator("#board-open-" + (mode === "wheel" ? "slots" : "wheel"))
        .click();
      await r.getByText(/Finish or abandon this series/).waitFor();
      assert.equal(await r.locator("#board-review").isVisible(), false);
      assert.equal(
        await r.locator("[data-commitment]").first().textContent(),
        key,
      );
      console.log("PASS unfinished series protected");
      await r.locator("[data-auto]").click();
    }
    await r.locator("#board-winner:visible").waitFor();
    const winner = await r
      .locator("#board-winner")
      .getAttribute("data-artwork-id");
    assert(ids.includes(winner));
    assert(
      (await nav.locator("[data-picked-piece]").getAttribute("href")).endsWith(
        "/" + winner,
      ),
    );
    const switchBack = async () => {
      await page
        .getByRole("button", { name: "Spin", exact: true })
        .first()
        .click();
      await nav.waitFor();
    };
    const returnBoard = nav.locator('[data-share-return="board"]');
    const order = () =>
      s
        .locator("#board-list li[data-piece]")
        .evaluateAll((rows) => rows.map((x) => x.dataset.piece));
    await r.locator('#board-winner [data-share-return="artwork"]').click();
    const detail = s.getByRole("dialog", {
      name: "Artwork review",
      exact: true,
    });
    await detail.waitFor();
    assert((await detail.textContent()).includes(winner));
    assert.equal(
      await detail.locator("h2").first().textContent(),
      await r.locator("#board-winner h2").textContent(),
    );
    await detail.locator("#review img").first().waitFor();
    await detail
      .locator("#review img")
      .first()
      .evaluate((el) => el.decode());
    await detail.locator("header button").first().click();
    assert.deepEqual(await order(), ids);
    await switchBack();
    await returnBoard.click();
    await s.getByText("The board matches the order in Spin.").waitFor();
    assert.deepEqual(await order(), ids);
    await s.locator("#board-list [data-down]").first().click();
    const edited = [ids[1], ids[0], ...ids.slice(2)];
    assert.deepEqual(await order(), edited);
    await switchBack();
    await returnBoard.click();
    await s.locator("#board-preview").waitFor();
    assert.deepEqual(await order(), edited);
    await s.locator("#board-apply").click();
    assert.deepEqual(await order(), ids);
    await s.locator("#board-undo").click();
    assert.deepEqual(await order(), edited);
    console.log(
      "PASS",
      engine.name(),
      mode,
      n,
      winner,
      "detail, compare, preserve edits, apply and undo",
    );
  } finally {
    await b.close();
  }
}
run(
  process.argv[2] === "webkit" ? webkit : chromium,
  process.argv[3] || "wheel",
  +(process.argv[4] || 4),
).catch((e) => {
  console.error(e.stack.slice(0, 670));
  process.exitCode = 1;
});
