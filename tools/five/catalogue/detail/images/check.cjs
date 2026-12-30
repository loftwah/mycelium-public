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
    page.setDefaultTimeout(45000);
    page.on("pageerror", (e) => console.error(e.message.slice(0, 135)));
    await f.waitForSelector("#keep-view:enabled", { state: "attached" });
    await f.click("#see-archive");
    await f.selectOption("#scope", "files");
    const maestro = process.env.APP_COMPOSER;
    const { buildSync } = require("../../../legacy/node_modules/esbuild");
    const ref = await browser.newPage({ hasTouch: !!touch });
    const script = buildSync({
      entryPoints: [maestro + "/src/browser/share-framing.ts"],
      bundle: true,
      write: false,
      format: "iife",
      globalName: "upstream",
    }).outputFiles[0].text;
    const panel = fs
      .readFileSync(
        maestro + "/src/components/ShareArtworkDetail.astro",
        "utf8",
      )
      .split("\n")
      .slice(158, 186)
      .join("\n");
    assert.equal(
      panel + "\n",
      fs.readFileSync(__dirname + "/panel.html", "utf8"),
    );
    await ref.addScriptTag({ content: script });
    await f.evaluate(() => {
      Object.defineProperties(navigator, {
        clipboard: {
          configurable: true,
          value: {
            write: async (items) => {
              let blob = await items[0].getType("image/png");
              window.png = (await createImageBitmap(blob)).width;
            },
          },
        },
        canShare: { configurable: true, value: () => true },
        share: {
          configurable: true,
          value: async (d) => {
            if (d.url) window.sharedUrl = d.url;
            if (d.files) {
              const bytes = await d.files[0].arrayBuffer();
              window.fileHash = Array.from(
                new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
                (x) => x.toString(16).padStart(2, "0"),
              ).join("");
            }
          },
        },
      });
    });
    const folder = process.argv[3];
    for (const id of [
      "composer-spin-arcade-fast-food",
      "composer-media-studio",
      "woodhouse-art-1326",
      "it-kept-working",
      "cloudflare-cost-audit-cover",
    ]) {
      const x = rows.find((r) => r.assetId === id);
      const search = f.locator(".gallery-controls [name=art]");
      await search.fill(id);
      await search.press("Enter");
      const tile = f.locator("#artwork-" + id + " [data-artwork-open]").first();
      await activate(tile);
      const d = f.locator("dialog[aria-label='Artwork review']");
      const file = x.full
        ? process.env.SRC + "/projects/share/bundle/" + x.full
        : x.previewUrl.includes("composer.loftwah.com")
          ? maestro + "/public" + new URL(x.previewUrl).pathname
          : folder + "/" + id + ".preview";
      const bytes = fs.readFileSync(file);
      const mimeType =
        "image/" + x.previewUrl.split(".").pop().replace("jpg", "jpeg");
      const input = d.locator("[data-preview-input]");
      if (
        x.previewUrl !== x.original.url &&
        id !== "it-kept-working" &&
        !process.env.RESTORED_DETAILS
      ) {
        await input.waitFor({ state: "attached" });
        assert.equal(await input.count(), 1);
        await input.setInputFiles({
          name: "bad.jpg",
          mimeType,
          buffer: Buffer.from("wrong"),
        });
        await d.getByText(/does not match the preview/).waitFor();
        assert(await d.locator("[data-frame]").isHidden());
        await input.setInputFiles({ name: "ok.jpg", mimeType, buffer: bytes });
        await input.waitFor({ state: "detached", timeout: 4500 });
      }
      await d.locator("[data-frame]").waitFor({ state: "attached" });
      assert.equal(await input.count(), 0);
      await ref.evaluate(
        ({ panel, base64, mimeType, id }) => {
          document.body.innerHTML =
            '<div data-asset-id="' + id + '"></div>' + panel;
          const file = new File(
            [Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))],
            "preview",
            { type: mimeType },
          );
          upstream.mountFraming(document.body, async () => file);
        },
        { panel, base64: bytes.toString("base64"), mimeType, id },
      );
      const left = ref.locator("[data-frame]"),
        right = d.locator("[data-frame]");
      for (const root of [left, right]) {
        await activate(root.locator("summary"));
        await root
          .locator("canvas")
          .waitFor({ state: "visible", timeout: 30000 });
      }
      const sizes =
        id === "composer-spin-arcade-fast-food"
          ? ["1080x1080", "1080x1350", "1080x1920", "1200x630", "1600x900"]
          : ["1200x630"];
      for (const size of sizes) {
        for (const root of [left, right]) {
          await root.evaluate((p, size) => {
            const [format, fit] = p.querySelectorAll("select");
            format.value = size;
            fit.value = size === "1080x1920" ? "fit" : "fill";
            [...p.querySelectorAll("input")].forEach(
              (el, i) => (el.value = ["17", "75", "1.35"][i]),
            );
            format.dispatchEvent(new Event("input", { bubbles: true }));
          }, size);
        }
        const expected = await left
          .locator("canvas")
          .evaluate((c) => c.toDataURL().split(",")[1]);
        console.log(
          "saving",
          size,
          await right.locator("canvas").evaluate((c) => [c.width, c.height]),
        );
        await right
          .getByText("Save PNG", { exact: true })
          .scrollIntoViewIfNeeded();
        await page.bringToFront();
        const pending = page.waitForEvent("download", { timeout: 15000 });
        await activate(right.getByText("Save PNG", { exact: true }));
        const dl = await pending;
        assert.equal(dl.suggestedFilename(), id + "-" + size + ".png");
        const png = fs.readFileSync(await dl.path());
        assert.deepEqual(
          [png.readUInt32BE(16), png.readUInt32BE(20)],
          size.split("x").map(Number),
        );
        assert(
          png.equals(Buffer.from(expected, "base64")),
          "PNG mismatch " + id + " " + size,
        );
      }
      await activate(right.getByText("Reset crop"));
      assert.deepEqual(
        await right
          .locator("input")
          .evaluateAll((els) => els.map((el) => el.value)),
        ["50", "50", "1"],
      );
      await activate(d.getByText("More sharing options", { exact: true }));
      await activate(d.locator("[data-gallery-native]"));
      assert.match(
        await f.evaluate(() => window.sharedUrl),
        new RegExp("/share/artwork/" + id + "[?]share=[a-f0-9]{16}$"),
      );
      await activate(d.locator("[data-gallery-share-image]"));
      await f.waitForFunction(
        (hash) => window.fileHash === hash,
        createHash("sha256").update(bytes).digest("hex"),
        { timeout: 15000 },
      );
      if (await d.locator("[data-gallery-copy-image]").isVisible()) {
        await f.evaluate(() => (window.png = 0));
        await activate(d.locator("[data-gallery-copy-image]"));
        await f.waitForFunction(() => window.png > 0, undefined, {
          timeout: 15000,
        });
      }
      console.log(
        "PASS",
        engine.name(),
        id,
        sizes.length,
        "crops and image share",
      );
      await activate(d.locator("header button").first());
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
