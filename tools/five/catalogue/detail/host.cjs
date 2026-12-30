// Isolated Oyster with a restored archive. Keep the system clipboard untouched.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const rows = require(process.env.CATALOGUE);
const thumbs = require("../previews.json");
const rid = JSON.parse(
  fs.readFileSync(process.argv[2] + "/share/local.log"),
).active;
async function run(engine, width) {
  const browser = await engine.launch();
  try {
    const { page, f } = await require(process.env.SHARE_HOST).open(
      browser,
      rid,
    );
    assert.equal(new URL(page.url()).hostname, "127.0.0.1");
    await page.setViewportSize({ width, height: 844 });
    page.setDefaultTimeout(9000);
    page.on("pageerror", (e) => console.error(e.message.slice(0, 135)));
    await f.waitForSelector("#keep-view:enabled", { state: "attached" });
    await f.click("#see-archive");
    await f.selectOption("#scope", "files");
    await f.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (t) => {
            if (window.rejectCopy) throw Error("No clipboard");
            window.testCopy = t;
          },
        },
      }),
    );
    for (const id of ["cloudflare-cost-audit-cover", "woodhouse-art-1326"]) {
      const x = rows.find((r) => r.assetId === id);
      const search = f.locator(".gallery-controls [name=art]");
      await search.fill(id);
      await search.press("Enter");
      const tile = f.locator("#artwork-" + id + " [data-artwork-open]");
      await tile.first().click();
      const detail = f.locator("dialog[aria-label='Artwork review']");
      const url = "https://composer.loftwah.com/share/artwork/" + id;
      const caption = detail.locator("[data-caption]");
      await detail.getByText("Write a caption", { exact: true }).click();
      assert.equal(await caption.inputValue(), x.caption || x.title);
      assert.equal(await caption.getAttribute("maxlength"), "1500");
      await caption.fill("   ");
      assert(await detail.locator("[data-copy-caption]").isDisabled());
      await caption.fill("  First line\nSecond line.  ");
      for (const [key, expected, field] of [
        [
          "copy-caption",
          ["First line\nSecond line.", x.credit, url].join("\n\n"),
          "caption-fallback",
        ],
        ["gallery-copy", url, "gallery-copy-fallback"],
        ["gallery-copy-alt", x.alt, "gallery-alt-field"],
      ]) {
        const action = detail.locator("[data-" + key + "]");
        await f.evaluate(() => {
          window.rejectCopy = false;
          window.testCopy = null;
        });
        await action.click();
        assert.equal(await f.evaluate(() => window.testCopy), expected);
        await f.evaluate(() => {
          window.rejectCopy = true;
        });
        await action.click();
        const fallback = detail.locator("[data-" + field + "]");
        await fallback.waitFor();
        assert.equal(await fallback.inputValue(), expected);
        assert(
          await fallback.evaluate(
            (el) =>
              el.selectionStart === 0 && el.selectionEnd === el.value.length,
          ),
        );
      }
      console.log(
        "PASS",
        engine.name(),
        id,
        "caption, link, alt and manual selection",
      );
      const enter = detail.locator("[data-gallery-focus-open]");
      await enter.click();
      const focus = f.locator("[data-gallery-focus][open]");
      await focus.waitFor();
      assert.equal(await focus.locator("h2").textContent(), x.title);
      const img = focus.locator("img");
      await img.evaluate((el) => el.decode());
      assert.equal(await img.getAttribute("alt"), x.alt);
      assert.equal(
        await img.getAttribute("src"),
        await detail.locator("#review img").first().getAttribute("src"),
      );
      assert(
        await focus.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      assert.equal(await focus.locator("[data-vote]").count(), 2);
      for (const key of ["liked", "less"]) {
        const selector = '[data-vote="' + key + '"]';
        const b = focus.locator(selector);
        const original = await b.getAttribute("aria-pressed");
        assert(["false", "true"].includes(original));
        const changed = original === "true" ? "false" : "true";
        await b.click();
        await focus
          .locator(selector + '[aria-pressed="' + changed + '"]:enabled')
          .waitFor();
        assert.equal(
          await detail.locator(selector).first().getAttribute("aria-pressed"),
          changed,
        );
        await b.click();
        await focus
          .locator(selector + '[aria-pressed="' + original + '"]:enabled')
          .waitFor();
        assert.equal(
          await detail.locator(selector).first().getAttribute("aria-pressed"),
          original,
        );
      }
      console.log(
        "PASS",
        engine.name(),
        id,
        "focus and detail reactions agree and restore",
      );
      await focus.locator("[data-focus-zoom]").click();
      assert.equal(
        await focus
          .getByText("Fit", { exact: true })
          .getAttribute("aria-pressed"),
        "true",
      );
      const preview = thumbs.find((t) => t.id === id);
      if (preview) {
        const [dl] = await Promise.all([
          page.waitForEvent("download"),
          focus.getByRole("button", { name: "Save preview" }).click(),
        ]);
        assert.equal(
          createHash("sha256")
            .update(fs.readFileSync(await dl.path()))
            .digest("hex"),
          preview.sha,
        );
      }
      await page.keyboard.press("Escape");
      await focus.waitFor({ state: "hidden" });
      await f.waitForFunction(() =>
        document.activeElement.hasAttribute("data-gallery-focus-open"),
      );
      await enter.click();
      assert.equal(
        await focus.locator("[data-focus-zoom]").innerText(),
        "Zoom",
      );
      await focus.locator("[data-focus-close]").click();
      await detail.locator("header button").first().click();
      await tile.first().click();
      assert.equal(await caption.inputValue(), x.caption || x.title);
      await detail.locator("header button").first().click();
      console.log(
        "PASS",
        engine.name(),
        width,
        id,
        "focus, zoom, Escape, reset, draft discarded",
      );
    }
  } finally {
    await browser.close();
  }
}
run(chromium, 1280)
  .then(() => run(webkit, 390))
  .catch((e) => {
    console.error(e.stack.slice(0, 680));
    process.exitCode = 1;
  });
