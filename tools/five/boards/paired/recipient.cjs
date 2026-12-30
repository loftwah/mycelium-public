// Two fresh isolated contexts. Never touch the system clipboard or send a share.
const { chromium, webkit } = require("playwright");
const fs = require("node:fs"),
  assert = require("node:assert/strict");
const rid = JSON.parse(fs.readFileSync(process.argv[2])).active;
const ids = [
  "cloudflare-cost-audit-cover",
  "cloudflare-cost-audit-square",
  "it-kept-working",
  "maestro-brand-current-mark",
];
const canonical = "https://composer.loftwah.com/share/artwork/" + ids[2];
const board = (list) =>
  "https://composer.loftwah.com/share?" +
  new URLSearchParams({ board: list.join(",") });
async function run(engine, width) {
  const b = await engine.launch();
  try {
    const errors = [];
    async function fresh() {
      const { page, f } = await require(process.env.SHARE_HOST).open(b, rid);
      assert.equal(new URL(page.url()).hostname, "127.0.0.1");
      page.setDefaultTimeout(7000);
      page.on("pageerror", (e) => errors.push(e.message.slice(0, 100)));
      await page.setViewportSize({ width, height: 844 });
      await f.waitForFunction(
        () => typeof window.receiveShareBoard === "function",
      );
      await f.locator("#see-archive").press("Enter");
      return { page, f };
    }
    const sender = await fresh();
    const a = sender.f;
    await a.evaluate(() => {
      Object.defineProperties(navigator, {
        clipboard: {
          configurable: true,
          value: {
            writeText: async (text) => {
              window.copied = text;
            },
          },
        },
        share: {
          configurable: true,
          value: async (data) => {
            window.sent = data.url;
          },
        },
      });
    });
    const query = ".gallery-controls [name=art]";
    await a.locator(query).fill(ids[2]);
    await a.locator(query).press("Enter");
    await a
      .locator("#artwork-" + ids[2] + " [data-artwork-open]")
      .first()
      .press("Enter");
    await a.locator("[data-gallery-copy]").first().press("Enter");
    const link = await a.evaluate(() => window.copied);
    assert.equal(link, canonical);
    await a.getByText("More sharing options", { exact: true }).press("Enter");
    await a.locator("[data-gallery-native]").first().waitFor();
    await a.locator("[data-gallery-native]").first().press("Enter");
    const native = await a.evaluate(() => window.sent);
    assert(native.startsWith(link + "?share="));
    await sender.page.close();
    const { f, page } = await fresh();
    const search = f.locator(query);
    const detail = f.locator('dialog[aria-label="Artwork review"]');
    const press = (selector) => f.locator(selector).press("Enter");
    const paste = async (url) => {
      const stopped = await search.evaluate((el, text) => {
        el.select();
        const e = new Event("paste", { bubbles: true, cancelable: true });
        Object.defineProperty(e, "clipboardData", {
          value: { getData: () => text },
        });
        return !el.dispatchEvent(e);
      }, url);
      assert(stopped);
    };
    const order = () =>
      f
        .locator("#board-list [data-piece]")
        .evaluateAll((rows) => rows.map((x) => x.dataset.piece));
    const checkPiece = async () => {
      await detail.waitFor();
      assert.equal(
        await detail
          .locator("[data-gallery-copy]")
          .first()
          .getAttribute("data-gallery-copy"),
        canonical,
      );
    };
    await search.fill(link);
    await search.press("Enter");
    await checkPiece();
    await press("#add-pick");
    await search.fill(ids[0]);
    await search.press("Enter");
    await detail.waitFor({ state: "hidden" });
    const shortlist = await f.innerText("#shelf");
    assert.match(shortlist, /1/);
    await paste(native);
    await checkPiece();
    await detail.getByText(/match this link/).waitFor();
    await detail.locator("header button").first().press("Enter");
    assert.equal(await search.inputValue(), ids[0]);
    const url = board(ids);
    assert(url.length > 100);
    await paste(url);
    await f.waitForSelector("#board-apply:visible");
    assert.deepEqual(await order(), []);
    await press("#board-apply");
    assert.deepEqual(await order(), ids);
    const field = f.locator("#board-link");
    await field.fill(link + "?share=0000000000000000");
    await field.press("Enter");
    await checkPiece();
    await detail.getByText(/differ from this archive/).waitFor();
    await detail.locator("header button").first().press("Enter");
    assert.deepEqual(await order(), ids);
    for (const bad of [
      link + "#x",
      link + "?share=1",
      link.replace("composer.", "other."),
      link.replace(ids[2], "live-123"),
      link + "-missing",
      board([ids[0], ids[0]]),
    ]) {
      await field.fill(bad);
      await field.press("Enter");
      assert(!(await detail.isVisible()));
      assert(!(await f.isVisible("#board-apply")));
      assert.deepEqual(await order(), ids);
    }
    const next = ids.slice().reverse();
    await field.fill(board(next));
    await field.press("Enter");
    // Close and paste in the same task so the old close event is still queued.
    await f.evaluate((text) => {
      document.getElementById("board-close").click();
      const input = document.querySelector(".gallery-controls [name=art]");
      input.select();
      const e = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(e, "clipboardData", {
        value: { getData: () => text },
      });
      input.dispatchEvent(e);
    }, board(next));
    await f.waitForSelector("#board-apply:visible");
    assert.deepEqual(await order(), ids);
    await press("#board-apply");
    assert.deepEqual(await order(), next);
    await press("#board-undo");
    assert.deepEqual(await order(), ids);
    await press("#board-close");
    assert.equal(await f.innerText("#shelf"), shortlist);
    assert.equal(await search.getAttribute("maxlength"), "100");
    assert.deepEqual(errors, []);
    console.log(
      "PASS",
      engine.name(),
      width,
      rid,
      "copy, native share, fresh recipient, changed metadata, invalid links, long board, cancel, replace, undo and shortlist",
    );
  } finally {
    await b.close();
  }
}
(async () => {
  await run(chromium, 1280);
  await run(webkit, 390);
})().catch((e) => {
  console.error(e.stack.slice(0, 640));
  process.exitCode = 1;
});
