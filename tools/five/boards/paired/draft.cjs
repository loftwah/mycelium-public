const upstream = require("node:module").createRequire(
  process.env.APP_COMPOSER + "/package.json",
);
const { PNG } = upstream("pngjs"),
  jsQR = upstream("jsqr");
function verifyCode(bytes, href, story = false) {
  const image = PNG.sync.read(bytes);
  if (story) {
    assert.deepEqual([image.width, image.height], [1080, 1920]);
    const crop = new PNG({ width: 320, height: 320 });
    PNG.bitblt(image, crop, 84, 1322, 320, 320, 0, 0);
    assert.equal(jsQR(new Uint8ClampedArray(crop.data), 320, 320)?.data, href);
  } else
    assert.equal(
      jsQR(new Uint8ClampedArray(image.data), image.width, image.height)?.data,
      href,
    );
}
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium, webkit } = require("playwright");
const [receipt, engine] = process.argv.slice(2);
const rid = JSON.parse(fs.readFileSync(receipt)).releaseId;
const choices = (f) =>
  f.locator("[data-control=label]").evaluateAll((a) => a.map((e) => e.value));
async function run() {
  const browser = await { chromium, webkit }[engine].launch();
  try {
    const { page, f } = await require(process.env.SPIN_HOST).open(browser, rid);
    assert.equal(new URL(page.url()).hostname, "127.0.0.1");
    const slots = engine === "webkit";
    await page.setViewportSize({ width: slots ? 390 : 1280, height: 870 });
    await f.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async (t) => (window.copied = t) },
        configurable: true,
      }),
    );
    const click = (k) => f.click("[data-" + k + "]", { timeout: 5500 });
    const link = async () => f.inputValue("[data-share-url]");
    const share = async () => {
      await click("share");
      await f.waitForSelector("[data-share-dialog][open]", { timeout: 3500 });
      const href = await link(),
        url = new URL(href);
      assert.equal(url.origin, "https://spin.loftwah.com");
      assert(!url.searchParams.has("session"));
      assert.equal(url.searchParams.get("display"), slots ? "slots" : null);
      await click("copy-link");
      assert.equal(await f.evaluate(() => window.copied), href);
      await click("show-qr");
      await f.waitForSelector("[data-room-code] canvas", { timeout: 3000 });
      const encoded = await f
        .locator("[data-room-code] canvas")
        .evaluate((c) => c.toDataURL().split(",")[1]);
      verifyCode(Buffer.from(encoded, "base64"), href);
      await click("show-qr");
      if (!url.hash)
        await f.locator("[data-pack-preview]").evaluate((img) => img.decode());
      const [file] = await Promise.all([
        page.waitForEvent("download", { timeout: 6500 }),
        click("story"),
      ]);
      assert.equal(file.suggestedFilename(), "spin-story.png");
      verifyCode(fs.readFileSync(await file.path()), href, true);
      await page.keyboard.press("Escape");
      await f.waitForSelector("[data-share-dialog]", {
        state: "hidden",
        timeout: 3000,
      });
      return href;
    };
    if (slots) {
      await click("view=slots");
      if (await f.isVisible("[data-game-skip]")) await click("game-skip");
    }
    await click("quick-preset=game");
    const preset = await share();
    assert.equal(new URL(preset).searchParams.get("preset"), "game");
    console.log("PASS preset and QR", engine);
    await click("edit-choices");
    const question = "What next? Fictional test & café";
    await f.fill("[name=question]", question);
    await click("editor-done");
    const expected = await choices(f);
    const href = await share();
    assert.notEqual(href, preset);
    await f.evaluate(() => (window.copied = ""));
    await click("fast-copy");
    assert.equal(await f.evaluate(() => window.copied), href);
    const recipient = await browser.newPage();
    await recipient.route("**/*", (r) =>
      r.request().method() === "GET" &&
      ["https://spin.loftwah.com", "https://composer.loftwah.com"].includes(
        new URL(r.request().url()).origin,
      )
        ? r.continue()
        : r.abort(),
    );
    await recipient.goto(href, { waitUntil: "domcontentloaded" });
    await recipient.waitForFunction(
      (q) => document.querySelector("[name=question]")?.value === q,
      question,
      { timeout: 7500 },
    );
    assert.deepEqual(await choices(recipient), expected);
    assert.equal(
      await recipient.getAttribute("[data-spin]", "data-display"),
      slots ? "slots" : "wheel",
    );
    console.log("PASS fresh recipient, mode, question and choices", engine);
    await recipient.close();
    await f.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", { value: undefined }),
    );
    await click("fast-copy");
    await f.waitForSelector("[data-link-field]:visible", { timeout: 3000 });
    assert.equal(await link(), href);
    await page.keyboard.press("Escape");
    await click("spin-now");
    await f.waitForSelector("[data-spin-again]:visible:enabled", {
      timeout: 12000,
    });
    assert(!(await f.isVisible("[data-fast-copy]")));
    await click("share");
    assert(await f.isVisible("#result-sheet"));
    assert(!(await f.isVisible("[data-share-dialog]")));
    await f.click("#exit-result");
    await f.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async (t) => (window.copied = t) },
        configurable: true,
      }),
    );
    await click("fresh-play");
    assert.equal(await share(), href);
    if (!(await f.isVisible("[name=bestOf]"))) await click("wheel-options");
    await f.selectOption("select[name=bestOf]", "3");
    const series = await share();
    assert.equal(new URL(series).searchParams.get("rounds"), "3");
    await click("spin-now");
    await f.waitForSelector("[data-draw]:visible:enabled", { timeout: 10000 });
    assert(!(await f.isVisible("[data-fast-copy]")));
    assert(!(await f.isVisible("[data-share]")));
    console.log(
      "PASS decoded dialog QR and exported Story QR, open series isolation",
      engine,
    );
    console.log(
      "PASS manual copy, private result isolation and return to editable copy",
      engine,
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
