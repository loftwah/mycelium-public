// Isolated Share, fresh account. Simulate clipboard writes without changing the OS clipboard.
const { chromium, webkit } = require("playwright"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const rid = JSON.parse(fs.readFileSync(process.argv[2])).active;
async function run(engine) {
  const b = await engine.launch();
  try {
    const { page, f } = await require(process.env.SHARE_HOST).open(b, rid);
    assert.equal(new URL(page.url()).origin, "http://127.0.0.1:19625");
    page.setDefaultTimeout(6500);
    await f.waitForFunction(
      () => typeof window.receiveShareBoard === "function",
    );
    await f.evaluate(() => window.shareArchiveReady);
    const cards = f.locator(".gallery-grid article"),
      first = cards.first();
    const ids = () => cards.evaluateAll((xs) => xs.map((e) => e.id));
    const base = await ids();
    assert.equal(base.length, 24);
    await f.evaluate(() => {
      window.firstTile = document.querySelector(".gallery-grid article");
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (t) => {
            if (window.refuse) throw Error();
            window.copied = t;
          },
        },
      });
    });
    const copy = first.locator("[data-send-piece]");
    await copy.click();
    const url =
      "https://composer.loftwah.com/share/artwork/" + base[0].slice(8);
    assert.equal(await f.evaluate(() => window.copied), url);
    assert.equal(
      await first.locator("[data-send-status]").innerText(),
      "Copied",
    );
    await f.evaluate(() => (window.refuse = true));
    await copy.press("Enter");
    const field = first.locator("[data-send-status] input");
    assert.equal(await field.inputValue(), url);
    assert(
      await field.evaluate(
        (e) =>
          e.readOnly &&
          e.selectionEnd === e.value.length &&
          e.selectionStart === 0,
      ),
    );
    await f.locator("[data-artwork-next]").press("Enter");
    const both = await ids();
    assert.equal(both.length, 48);
    assert.deepEqual(both.slice(0, 24), base);
    assert.equal(new Set(both).size, 48);
    assert(await first.evaluate((e) => window.firstTile === e));
    assert(
      await cards.nth(24).evaluate((e) => e.contains(document.activeElement)),
    );
    console.log(engine.name(), both[24], both.at(-1));
    const pin = cards.nth(24).locator("[data-pin]");
    await pin.click();
    assert.equal(await pin.getAttribute("aria-pressed"), "true");
    assert.deepEqual(await ids(), both);
    await f.locator(".open-board").click();
    assert(await f.locator("#board-picks").isVisible());
    await page.keyboard.press("Escape");
    await f.locator("#board-picks").waitFor({ state: "hidden" });
    await pin.press("Enter");
    assert.equal(await pin.getAttribute("aria-pressed"), "false");
    assert.deepEqual(await ids(), both);
    await f.locator(".gallery-tools-link").press("Enter");
    await f.locator("#archive-view summary").press("Enter");
    await f.evaluate(() => {
      window.saveToHost = async (name, blob) => {
        window.saved = JSON.parse(await blob.text());
      };
    });
    await f.locator("#view-file-save").press("Enter");
    await f.waitForFunction(() => !!window.saved);
    const saved = await f.evaluate(() => window.saved);
    assert.equal(saved.visible.length, 24);
    assert.equal(saved.pages.length, 2);
    await f.locator("#back").press("Enter");
    assert.deepEqual(await ids(), base);
    await f
      .locator("#view-file")
      .setInputFiles({
        name: "view.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(saved)),
      });
    await f.waitForFunction(
      (id) => document.querySelector(".gallery-grid article").id === id,
      both[24],
    );
    assert.deepEqual(await ids(), both.slice(24));
    await f.locator("#back").press("Enter");
    await f
      .locator("[data-artwork-next]")
      .evaluate((e) =>
        e.scrollIntoView({ block: "center", behavior: "instant" }),
      );
    await f.waitForFunction(
      () => document.querySelectorAll(".gallery-grid article").length === 48,
    );
    assert.deepEqual(await ids(), both);
    await f.locator("[name=art]").fill("Cloudflare Cost Audit");
    await f.locator("[name=art]").press("Enter");
    assert((await ids()).length < 24);
    console.log(
      "PASS",
      engine.name(),
      rid,
      "copy, denial, append, focus, board, saved page, auto loading and search",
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
