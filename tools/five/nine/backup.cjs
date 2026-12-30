const launchBrowser = require("../browser-check.cjs");
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const [out, receipt, engineName] = process.argv.slice(2);
assert(!engineName || ["chromium", "webkit"].includes(engineName));
fs.mkdirSync(out, { recursive: true });
const assets = [
  "after-midnight",
  "arcade-wars",
  "agent-squad",
  "blind-taste",
  "choose-fighter",
  "digital-archaeology",
  "fake-album",
  "top-nine",
  "first-token",
].map(
  (name) =>
    process.env.APP_COMPOSER +
    "/public/campaign/internet-workshop-20261122/" +
    name +
    "-v1-480.webp",
);
const rid = JSON.parse(fs.readFileSync(receipt)).releaseId;
const names = assets.map((_, i) => "Picture " + (i + 1));
const title = "Nine pictures",
  subtitle = "In order",
  byline = "Studio test";
async function show(f, s) {
  const locator = f.locator(s).first();
  await locator.evaluate((e) => {
    for (let p = e.parentElement; p; p = p.parentElement)
      if (p.tagName === "DETAILS") p.open = true;
  });
  return locator;
}
const keyboard = process.env.NINE_KEYBOARD === "1";
const touch = process.env.NINE_TOUCH === "1";
assert(!(touch && keyboard));
async function activate(button) {
  if (touch) return button.tap();
  if (!keyboard) return button.click();
  await button.waitFor({ state: "visible" });
  await button.press("Enter");
}
async function exercise(engine) {
  const b = await launchBrowser(engine);
  const label = engine.name();
  const file = (mode, ext) => path.join(out, label + "-" + mode + "." + ext);
  try {
    async function open(
      mode,
      address = "https://composer.loftwah.com/top-nine",
    ) {
      let page, f;
      if (mode === "installed")
        ({ page, f } = await require(
          process.env.NINE_HOST || "./local.cjs",
        ).open(b, rid, { touch }));
      else {
        page = await b.newPage({ hasTouch: touch, reducedMotion: "reduce" });
        await page.route("**/*", (route) => {
          const u = new URL(route.request().url());
          if (
            route.request().method() === "GET" &&
            [
              "https://composer.loftwah.com",
              "https://maestro.loftwah.com",
            ].includes(u.origin)
          )
            return route.continue();
          return route.abort();
        });
        await page.goto(address, {
          waitUntil: "domcontentloaded",
        });
        f = page;
      }
      page.setDefaultTimeout(10000);
      page.on("pageerror", (e) =>
        console.log("browser", e.message.slice(0, 120)),
      );
      await page.setViewportSize({
        width: label === "chromium" ? 1280 : 390,
        height: 844,
      });
      await f.locator("[data-nine-preview]").waitFor();
      return { page, f };
    }
    async function save(page, f, selector, name) {
      const button = await show(f, selector);
      await button.waitFor({ state: "visible" });
      const pending = page.waitForEvent("download");
      await activate(button);
      const dl = await pending;
      await dl.saveAs(name);
      if (selector === "[data-backup-nine]")
        assert.equal(dl.suggestedFilename(), "my-top-nine-backup.zip");
    }
    const labels = (f) =>
      f
        .locator("[data-object]")
        .evaluateAll((all) => all.map((el) => el.value));
    const ready = (f) =>
      f.waitForFunction(
        () =>
          document.querySelectorAll("[data-nine-preview] [data-covered]")
            .length === 9,
      );
    const ordered = [names[8], ...names.slice(1, 8), names[0]];
    for (const mode of ["original", "installed"]) {
      const { page, f } = await open(mode);
      await f.evaluate(() =>
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: {
            writeText: async (value) => {
              if (window.deny) throw Error("denied");
              window.copied = value;
            },
          },
        }),
      );
      await (await show(f, "[data-exhibition-title]")).fill(title);
      await activate(f.locator("[data-nine-paste-shortcut]"));
      await f.locator("[data-list-text]").fill(names.join("\n"));
      await activate(f.locator("[data-list-fill]"));
      await activate(await show(f, "[data-copy]"));
      const href = await f.evaluate(() => window.copied);
      assert.equal(new URL(href).origin, "https://composer.loftwah.com");
      assert.equal(new URL(href).pathname, "/top-nine");
      assert.equal(
        JSON.parse(
          new URLSearchParams(new URL(href).hash.slice(1)).get("result"),
        ).title,
        title,
      );
      if (mode === "installed") {
        const receiver = await open("original", href);
        await receiver.f.locator("[data-nine-recipient]").waitFor();
        assert.deepEqual(await labels(receiver.f), names);
        assert.equal(
          await receiver.f.locator("[data-exhibition-title]").inputValue(),
          title,
        );
        await activate(receiver.f.locator("[data-nine-edit-result]"));
        assert.deepEqual(await labels(receiver.f), names);
        await receiver.page.close();
        await page.bringToFront();
        console.log(
          "PASS",
          label,
          "public recipient opens and edits nine titles",
        );
      }
      await f.locator("[data-nine-all-fields]").evaluate((el) => {
        if (el.getAttribute("aria-expanded") !== "true") el.click();
      });
      for (let i = 0; i < 9; i++)
        await f.locator("[data-object]").nth(i).fill("");
      await f.locator("[data-photo-files]").setInputFiles(assets);
      await ready(f);
      await (await show(f, "[data-exhibition-title]")).fill(title);
      await (await show(f, "[data-exhibition-subtitle]")).fill(subtitle);
      await (await show(f, "[data-byline]")).fill(byline);
      await show(f, "[data-object]");
      if (!(await f.locator("[data-object]").nth(1).isVisible()))
        await activate(f.locator("[data-nine-all-fields]"));
      for (let i = 0; i < 9; i++)
        await f.locator("[data-object]").nth(i).fill(names[i]);
      await (
        await show(f, '[aria-label="Fit for exhibit 1"]')
      ).selectOption("contain");
      const crop = await show(f, '[aria-label="Crop position for photo 9"]');
      await crop.press("Home");
      await crop.press("ArrowRight");
      const ranked = await show(f, "[data-nine-ranked]");
      if (touch) {
        if (!(await ranked.isChecked())) await ranked.tap();
        assert(await ranked.isChecked());
      } else if (!keyboard) await ranked.check();
      else if (!(await ranked.isChecked())) await ranked.press("Space");
      await (await show(f, "[data-order-index]")).selectOption("0");
      await f.locator("[data-swap-target]").selectOption("8");
      await activate(f.locator("[data-swap-slots]"));
      assert.deepEqual(await labels(f), ordered);
      await save(page, f, "[data-backup-nine]", file(mode, "zip"));
      await save(page, f, "[data-download]", file(mode, "png"));
      await save(
        page,
        f,
        "[data-nine-package]",
        file(mode + "-sharing", "zip"),
      );
      await save(page, f, "[data-nine-set]", file(mode + "-set", "zip"));
      await activate(await show(f, "[data-nine-caption-copy]"));
      const caption = await f.evaluate(() => window.copied);
      assert.equal(
        caption,
        [
          title,
          subtitle,
          "By " + byline,
          "Make your own Top Nine at https://composer.loftwah.com/share/experiences/top-nine",
        ].join("\n"),
      );
      await f.evaluate(() => (window.deny = true));
      await activate(f.locator("[data-nine-caption-copy]"));
      assert.equal(
        await f.locator("[data-nine-caption-manual]").inputValue(),
        caption,
      );
      await (await show(f, "[data-format]")).selectOption("wide");
      await save(page, f, "[data-download]", file(mode + "-wide", "png"));
      await page.close();
      console.log("PASS", label, mode, "prepared");
    }
    for (const mode of ["installed", "original"]) {
      const other = mode === "installed" ? "original" : "installed";
      const { page, f } = await open(mode);
      const zip = fs.readFileSync(file(other, "zip"));
      const input = await show(f, "[data-backup-open]");
      const note = f.locator("[data-backup-note]");
      const prior = await labels(f);
      await input.setInputFiles({
        name: "broken.zip",
        mimeType: "application/zip",
        buffer: zip.subarray(0, 99),
      });
      await note.filter({ hasText: "valid Top Nine backup" }).waitFor();
      assert.deepEqual(await labels(f), prior);
      const replace = f.locator("[data-backup-replace]");
      assert(await replace.isHidden());
      await input.setInputFiles(file(other, "zip"));
      await replace.waitFor();
      await (
        await show(f, "[data-exhibition-title]")
      ).fill("Retain this change");
      await activate(replace);
      await note.filter({ hasText: "Your board changed" }).waitFor();
      assert.equal(
        await f.locator("[data-exhibition-title]").inputValue(),
        "Retain this change",
      );
      await input.setInputFiles(file(other, "zip"));
      await activate(replace);
      await ready(f);
      assert.deepEqual(await labels(f), ordered);
      for (const [key, value] of [
        ["exhibition-title", title],
        ["exhibition-subtitle", subtitle],
        ["byline", byline],
      ])
        assert.equal(await f.locator("[data-" + key + "]").inputValue(), value);
      assert(await f.locator("[data-nine-ranked]").isChecked());
      assert.equal(
        await f.locator('[aria-label="Fit for exhibit 9"]').inputValue(),
        "contain",
      );
      assert.equal(
        await f
          .locator('[aria-label="Crop position for photo 1"]')
          .inputValue(),
        "1",
      );
      await save(
        page,
        f,
        "[data-backup-nine]",
        file(mode + "-reopened", "zip"),
      );
      await save(page, f, "[data-download]", file(mode + "-reopened", "png"));
      await page.close();
      console.log(
        "PASS",
        label,
        other,
        "to",
        mode,
        "nine pictures and labels, rank, metadata, broken ZIP and stale replacement",
      );
    }
    for (const suffix of [
      "zip",
      "png",
      "-wide.png",
      "-sharing.zip",
      "-set.zip",
    ]) {
      const [modifier, ext] = suffix.includes(".")
        ? suffix.split(".")
        : ["", suffix];
      const orig = fs.readFileSync(file("original" + modifier, ext));
      const cases = modifier
        ? ["installed"]
        : ["installed", "installed-reopened", "original-reopened"];
      for (const tag of cases)
        assert(
          orig.equals(fs.readFileSync(file(tag + modifier, ext))),
          label + " differs " + tag + suffix,
        );
    }
    console.log("PASS", label, "all archive and PNG bytes match");
  } finally {
    await b.close();
  }
}
(async () => {
  for (const engine of [chromium, webkit])
    if (!engineName || engine.name() === engineName) await exercise(engine);
})().catch((e) => {
  console.error(e.stack.slice(0, 715));
  process.exitCode = 1;
});
