const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  crypto = require("node:crypto");
const [r, where, only] = process.argv.slice(2),
  files = require("./manifest.json");
const rid = JSON.parse(fs.readFileSync(r + "/share/local.log")).active;
async function run(engine) {
  const b = await engine.launch();
  try {
    const { page, f } = await require(process.env.SHARE_HOST).open(b, rid);
    if (engine === webkit)
      await page.setViewportSize({ width: 390, height: 844 });
    const l = (s) => f.locator(s).first(),
      click = (s) => l(s).click();
    await click("#see-archive");
    await l("#scope").selectOption("full");
    await f.waitForFunction(() =>
      document
        .querySelector(".gallery-results p")
        .textContent.includes("of 193"),
    );
    await l("#scope").selectOption("files");
    for (const x of [
      files[0],
      ...["png", "webp"].map(
        (ext) =>
          files.filter((v) => v.ext === ext).sort((a, b) => a.size - b.size)[0],
      ),
    ]) {
      await l("[name=art]").fill(x.id);
      const tile = "#artwork-" + x.id + " [data-artwork-open]";
      await click(tile);
      await l("#download-image:enabled").waitFor();
      assert.match(
        await l("#review").innerText(),
        /Original · SHA-256 matches/,
      );
      await l("#review img").evaluate((i) => i.decode());
      if (x === files[0]) {
        await page.screenshot({
          path: r + "/" + where + "-" + engine.name() + ".jpg",
          quality: 90,
        });
        if (where === "local") {
          await click(".proof header button");
          await f.evaluate(() => {
            const orig = window.callShare;
            window.callShare = async (m, i) =>
              m === "archivePart" ? { status: 200, bytes: "AAAA" } : orig(m, i);
            window.restoreMethod = () => (window.callShare = orig);
          });
          await click(tile);
          await l("#review").filter({ hasText: "File check failed" }).waitFor();
          assert(await l("#download-image").isDisabled());
          await f.evaluate(() => window.restoreMethod());
          await click(".proof header button");
          await click(tile);
          await l("#download-image:enabled").waitFor();
          console.log("PASS corrupt part refused", engine.name());
        }
      }
      const [d] = await Promise.all([
        page.waitForEvent("download"),
        click("#download-image"),
      ]);
      assert.equal(
        crypto
          .createHash("sha256")
          .update(fs.readFileSync(await d.path()))
          .digest("hex"),
        x.sha,
      );
      console.log("PASS original", engine.name(), x.id, x.size);
      await click(".proof header button");
    }
  } finally {
    await b.close();
  }
}
(async () => {
  for (const e of [chromium, webkit])
    if (!only || only === e.name()) await run(e);
})();
