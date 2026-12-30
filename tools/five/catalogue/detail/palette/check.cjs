// Isolated Oyster with a restored archive. Keep the system clipboard untouched.
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const rows = require(process.env.CATALOGUE);
const rid = JSON.parse(
  fs.readFileSync(process.argv[2] + "/share/local.log"),
).active;
async function run(engine, width) {
  const browser = await engine.launch();
  try {
    const touch = engine === webkit && process.env.SHARE_TOUCH;
    const activate = async (target) => {
      await target.page().bringToFront();
      await target.scrollIntoViewIfNeeded();
      if (touch) await target.tap();
      else await target.click();
    };
    const { page, f } = await require(process.env.SHARE_HOST).open(
      browser,
      rid,
    );
    assert.equal(new URL(page.url()).hostname, "127.0.0.1");
    await page.setViewportSize({ width, height: 844 });
    page.setDefaultTimeout(18000);
    page.on("pageerror", (e) => console.error(e.message.slice(0, 135)));
    await f.waitForSelector("#keep-view:enabled", { state: "attached" });
    await f.click("#see-archive");
    await f.selectOption("#scope", "files");
    const maestro = process.env.APP_COMPOSER;
    const { buildSync } = require("../../../legacy/node_modules/esbuild");
    const ref = await browser.newPage({ hasTouch: !!touch });
    const script = buildSync({
      entryPoints: [maestro + "/src/browser/colour-study.ts"],
      bundle: true,
      write: false,
      format: "iife",
      globalName: "upstream",
    }).outputFiles[0].text;
    const { palette } = await import("./stage.mjs");
    const html = JSON.parse(
      palette()
        .split("const studyHTML=")[1]
        .split(";\nfunction mountPalette")[0],
    );
    const font = fs.readFileSync(
      maestro + "/public/brand/space-latin-20261018.woff2",
    );
    const base = "https://composer.loftwah.com/share/artwork/";
    await ref.route("**/*", (r) =>
      r.request().url().endsWith("woff2")
        ? r.fulfill({ body: font, contentType: "font/woff2" })
        : r.fulfill({
            body:
              '<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Space;src:url(/font.woff2);font-weight:300 700}</style>' +
              html,
            contentType: "text/html",
          }),
    );
    ref.setDefaultTimeout(15000);
    await f.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (text) => {
            if (window.reject) throw Error();
            window.last = text;
          },
        },
      }),
    );
    const dialog = f.locator("dialog.artwork-study");
    const match = async () => {
      for (const key of ["[data-brief]", "[data-status]", ".hex"]) {
        const get = (root) =>
          root
            .locator(key)
            .evaluateAll((els) => els.map((el) => el.value || el.textContent));
        assert.deepEqual(await get(dialog), await get(ref));
      }
    };
    for (const id of [
      "composer-spin-arcade-fast-food",
      "woodhouse-art-1326",
      "composer-media-studio",
    ]) {
      const x = rows.find((x) => x.assetId === id);
      const bytes = fs.readFileSync(
        x.full
          ? process.env.SRC + "/projects/share/bundle/" + x.full
          : process.argv[3] + "/" + id + ".preview",
      );
      const mimeType =
        "image/" + x.previewUrl.split(".").pop().replace("jpg", "jpeg");
      const search = f.locator(".gallery-controls [name=art]");
      await search.fill(id);
      await search.press("Enter");
      const tile = f.locator("#artwork-" + id + " [data-artwork-open]").first();
      await activate(tile);
      const d = f.locator("dialog[aria-label='Artwork review']");
      if (!x.full && !process.env.RESTORED_DETAILS)
        await d
          .locator("[data-preview-input]")
          .setInputFiles({ name: "preview", mimeType, buffer: bytes });
      const open = d.locator("[data-colours]");
      await activate(open);
      assert.equal(await d.locator("[data-preview-input]").count(), 0);
      const picker = dialog.locator("[data-picker]");
      await picker.waitFor({ state: "visible" });
      const revision = await dialog
        .locator("[data-palette]")
        .getAttribute("data-revision");
      await ref.goto(base + id + "/palette");
      await ref.addScriptTag({ content: script });
      await ref.evaluate(
        async (data) => {
          const desk = document.querySelector("[data-palette]");
          Object.assign(desk.dataset, data);
          await document.fonts.load("600 72px Space");
          await upstream.startColourStudy(desk);
        },
        {
          id,
          revision,
          source: base + id,
          title: x.title,
          preview: "data:" + mimeType + ";base64," + bytes.toString("base64"),
        },
      );
      await match();
      assert(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        "dialog overflow",
      );
      for (const root of [ref, dialog]) {
        await activate(root.locator("[data-swatch]").nth(3));
        const c = root.locator("[data-picker]");
        await c.evaluate((el) => {
          const r = el.getBoundingClientRect();
          el.dispatchEvent(
            new MouseEvent("click", {
              clientX: r.left + r.width * 0.3,
              clientY: r.top + r.height * 0.7,
            }),
          );
        });
      }
      // Restore exactly the app's coordinates in the source page to remove rounding differences between layouts.
      const link = async () => {
        await activate(dialog.locator("[data-share-palette]"));
        return f.evaluate(() => window.last);
      };
      const first = await link();
      assert(
        first.startsWith(base + id + "/palette#v=" + revision + "&points="),
      );
      await ref.evaluate(async (href) => {
        const old = document.querySelector("[data-palette]");
        const desk = old.cloneNode(true);
        old.replaceWith(desk);
        location.hash = new URL(href).hash;
        await upstream.startColourStudy(desk);
      }, first);
      for (const root of [ref, dialog]) {
        await activate(root.locator("[data-swatch]").nth(3));
        const c = root.locator("[data-picker]");
        await c.press("ArrowRight");
        await c.press("Shift+ArrowUp");
        await activate(root.locator(".brief summary"));
        await root.locator("[data-goal]").fill("a poster for the weekend");
      }
      await match();
      await activate(dialog.locator("[data-copy]"));
      assert.equal(
        await f.evaluate(() => window.last),
        await ref.locator("[data-brief]").inputValue(),
      );
      const edited = await link();
      assert.notEqual(first, edited);
      await f.evaluate(() => (window.reject = true));
      await activate(dialog.locator("[data-share-palette]"));
      assert.equal(
        await dialog.locator("[data-link-fallback]").inputValue(),
        edited,
      );
      await activate(dialog.locator("[data-copy]"));
      assert.equal(
        await dialog.locator("[data-copy-status]").textContent(),
        "Copy the selected brief.",
      );
      await f.evaluate(() => (window.reject = false));
      for (const [selector, ext] of [
        ["[data-css]", "css"],
        ["[data-png]", "png"],
      ]) {
        const download = async (p, root) => {
          await p.bringToFront();
          const pending = p.waitForEvent("download");
          await activate(root.locator(selector));
          const file = await pending;
          assert.equal(file.suggestedFilename(), id + "-palette." + ext);
          return fs.readFileSync(await file.path());
        };
        const expect = await download(ref, ref);
        const result = await download(page, dialog);
        assert(result.equals(expect), "different " + ext + " for " + id);
      }
      const restore = async (href) => {
        await activate(dialog.locator("[data-restore] summary"));
        await dialog.locator("[data-restore-link]").fill(href);
        await activate(dialog.locator("[data-apply]"));
        await picker.waitFor({ state: "visible" });
      };
      await restore(edited);
      assert.equal(
        await dialog.locator("[data-status]").textContent(),
        "Shared palette restored.",
      );
      assert.equal(await link(), edited);
      await restore(edited.replace(revision, "f".repeat(64)));
      assert.match(
        await dialog.locator("[data-status]").textContent(),
        /no longer matches/,
      );
      await activate(dialog.locator(".back"));
      await dialog.waitFor({ state: "hidden" });
      await activate(d.locator("header button").first());
      console.log(
        "PASS",
        engine.name(),
        id,
        "swatches, brief, link, CSS and PNG",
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
