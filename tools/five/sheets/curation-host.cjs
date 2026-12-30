const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const rid = JSON.parse(
  fs.readFileSync(process.argv[2] + "/share/local.log"),
).active;
async function test(engine, touch) {
  const browser = await engine.launch();
  try {
    const { page, f, call } = await require(process.env.SHARE_HOST).open(
      {
        newPage: () =>
          browser.newPage({
            hasTouch: touch,
            viewport: touch
              ? { width: 390, height: 844 }
              : { width: 1280, height: 960 },
          }),
      },
      rid,
    );
    assert.equal(new URL(page.url()).hostname, "127.0.0.1");
    page.setDefaultTimeout(5000);
    const tap = async (l) => l[touch ? "tap" : "click"]();
    await f.waitForSelector("#keep-view:enabled", { state: "attached" });
    const read = () => call("readCuration", {});
    const initial = await read();
    assert.equal(initial.owner, true);
    assert.deepEqual(initial.items, []);
    await tap(f.locator("#see-archive"));
    const tiles = f.locator("[data-artwork-grid] [data-artwork-id]");
    const tile = tiles.nth(2);
    const id = await tile.getAttribute("data-artwork-id");
    console.log("selected", id, await f.locator("[name=tag]").count());
    await tap(tile.locator("[data-artwork-open]"));
    const editor = f.locator(".team-art"),
      tags = editor.locator("[type=text]"),
      featured = editor.locator("[type=checkbox]"),
      save = editor.locator("button");
    await tags.fill("bad!");
    await tap(save);
    await editor.getByText(/Use up to 12/).waitFor();
    await tags.fill("Night sky, night sky, Blue");
    await tap(featured);
    await tap(save);
    await editor.getByText("Gallery settings saved.").waitFor();
    const [record] = (await read()).items;
    assert.equal(record.id, id);
    assert.equal(record.featured, true);
    assert.deepEqual(record.tags, ["night sky", "blue"]);
    console.log("PASS save", touch);
    await page.keyboard.press("Escape");
    await tap(f.locator(".gallery-filter-menu summary"));
    const sort = f.locator(".gallery-controls [name=sort]");
    await sort.selectOption("featured");
    await tap(f.locator(".gallery-filter-menu summary"));
    await f.waitForFunction(
      (id) =>
        document.querySelector("[data-artwork-grid] [data-artwork-id]")?.dataset
          .artworkId === id,
      id,
    );
    console.log("PASS featured order");
    const tag = f.locator(".gallery-controls [name=tag]");
    await tap(f.locator(".gallery-filter-menu summary"));
    await tag.selectOption("night sky");
    await tap(f.locator(".gallery-filter-menu summary"));
    await f.waitForFunction(
      () =>
        document.querySelectorAll("[data-artwork-grid] [data-artwork-id]")
          .length === 1,
    );
    assert.equal(await tiles.first().getAttribute("data-artwork-id"), id);
    await tap(tiles.first().locator("[data-artwork-open]"));
    assert.equal(await tags.inputValue(), "night sky, blue");
    const previous = { featured: true, tags: record.tags };
    assert.equal(
      (await call("saveCuration", { ...record, previous, tags: ["elsewhere"] }))
        .status,
      200,
    );
    await tags.fill("keep my draft");
    await tap(save);
    await editor.getByText(/This artwork changed/).waitFor();
    assert.equal(await tags.inputValue(), "keep my draft");
    assert.deepEqual((await read()).items[0].tags, ["elsewhere"]);
    await page.keyboard.press("Escape");
    await tap(f.locator("#refresh-curation"));
    await f.waitForFunction(
      () =>
        document.querySelector("[name=tag] option[value=elsewhere]") !== null,
    );
    await tap(
      f.locator('[data-artwork-id="' + id + '"] [data-artwork-open]').first(),
    );
    await tags.fill("");
    await tap(featured);
    await tap(save);
    await editor.getByText("Gallery settings saved.").waitFor();
    assert.deepEqual((await read()).items, []);
    console.log("PASS filter, stale draft and conflict");
  } finally {
    await browser.close();
  }
}
test(chromium, false)
  .then(() => test(webkit, true))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
