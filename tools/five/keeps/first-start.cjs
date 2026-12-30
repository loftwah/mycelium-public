// Requires a dedicated local test member with no kept draws.
const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const [directory, fixtures] = process.argv.slice(2);
const rid = JSON.parse(fs.readFileSync(directory + "/spin/local.log")).active;
const open = (browser) => require(process.env.SPIN_HOST).open(browser, rid);
async function run(mode) {
  const desktop = await chromium.launch();
  let expected;
  try {
    const { page, f, call } = await open(desktop);
    assert.equal(new URL(page.url()).hostname, "127.0.0.1");
    assert.deepEqual((await call("keptDraws", {})).items, []);
    await f.setInputFiles(
      "#board-file",
      fixtures + "/artwork-" + mode + ".json",
    );
    await f.waitForSelector("#board-review[open]");
    await f.selectOption("#board-rounds", "5");
    await f.click("#board-apply");
    await f.getByText(/Board loaded/).waitFor();
    const keep = f.locator("#keep-next");
    assert.equal(await keep.isVisible(), false);
    await f.check("#save-member");
    assert.equal(await keep.isChecked(), false);
    await keep.check();
    await f.uncheck("#save-member");
    assert.equal(await keep.isChecked(), false);
    await f.check("#save-member");
    await keep.check();
    let resolve;
    const lost = new Promise((r) => {
      resolve = r;
    });
    await page.route(
      "**/apps/maestro-spin/methods/startSeries",
      async (route) => {
        const response = await route.fetch({ maxRetries: 0 });
        await route.abort("failed");
        resolve(response.status());
      },
      { times: 1 },
    );
    await f.click("[data-spin-now]");
    assert.equal(
      await Promise.race([
        lost,
        page
          .waitForTimeout(8000)
          .then(() => 0)
          .catch(() => 0),
      ]),
      200,
    );
    assert.equal(await f.inputValue("#draw-id"), "");
    await page.context().close();
    console.log("PASS", mode, "closed without a first response");
  } finally {
    await desktop.close();
  }
  const mobile = await webkit.launch();
  try {
    const { page, f, call } = await open({
      newPage: () =>
        mobile.newPage({
          hasTouch: true,
          viewport: { width: 390, height: 844 },
          reducedMotion: "reduce",
        }),
    });
    const items = (await call("keptDraws", {})).items;
    assert.equal(items.length, 1);
    expected = items[0];
    assert.equal(expected.board, undefined);
    assert.equal(expected.slots, mode === "slots");
    const read = async () =>
      JSON.parse((await call("currentSeries", { id: expected.id })).record);
    const saved = await read();
    assert.equal(saved.revision, 0);
    await f.locator("#browse-draws").tap();
    const card = f.locator("#draw-list li button").first();
    assert((await card.innerText()).includes("In progress"));
    await card.tap();
    await f.waitForSelector("[data-auto]:enabled");
    assert.equal(await f.inputValue("#draw-id"), expected.id);
    assert.equal(await f.textContent("[data-commitment]"), saved.commitment);
    assert.equal(await f.getAttribute("[data-spin]", "data-display"), mode);
    assert.equal((await read()).revision, 0);
    await f.locator("[data-draw]").tap();
    await f.waitForFunction(() => !document.querySelector("#copy-id").disabled);
    assert.equal((await read()).revision, 1);
    console.log(
      "PASS",
      mode,
      "fresh WebKit recovered exact draw at zero and took one turn",
    );
  } finally {
    if (expected) {
      const { call } = await open(mobile);
      assert.equal(
        (await call("bookmarkDraw", { id: expected.id, keep: false })).status,
        200,
      );
    }
    await mobile.close();
  }
}
run("wheel")
  .then(() => run("slots"))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
