const { chromium, webkit } = require("playwright");
const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto");
const [root, where] = process.argv.slice(2);
const rid = JSON.parse(fs.readFileSync(root + "/share/local.log")).active;
const file = require("./formats.json").find(
  (x) => x.id === "prints-desktop-creative-archive" && x.slot === 2,
);
async function test(engine) {
  const b = await engine.launch();
  try {
    const { page, f } = await require(process.env.SHARE_HOST).open(b, rid);
    if (engine === webkit)
      await page.setViewportSize({ width: 390, height: 844 });
    const l = (s) => f.locator(s).first(),
      ready = () => l("#download-image:enabled").waitFor(),
      select = (n) => l("#artwork-format").selectOption(String(n));
    await l("#see-archive").click();
    await f.waitForFunction(() =>
      document.body.textContent.includes("113 alternate formats"),
    );
    await l("#scope").selectOption("files");
    await l("[name=art]").fill(file.id);
    await l("#artwork-" + file.id + " [data-artwork-open]").click();
    await ready();
    const pattern = new URL(page.url()).origin + "/**/methods/archivePart";
    let code, limit, count;
    await page.route(pattern, async (r) => {
      if (count < limit) {
        count++;
        return r.fulfill({ status: code, body: "Interrupted" });
      }
      return r.fallback();
    });
    const fail = (status, n = Infinity) => {
      code = status;
      limit = n;
      count = 0;
    };
    fail(500, 1);
    await select(2);
    await ready();
    assert.equal(count, 1);
    assert((await l("#review").innerText()).includes(file.sha));
    fail(503, 2);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      l("#download-image").click(),
    ]);
    assert.equal(count, 2);
    assert.equal(
      crypto
        .createHash("sha256")
        .update(fs.readFileSync(await download.path()))
        .digest("hex"),
      file.sha,
    );
    console.log("PASS transient preview and save", engine.name());
    fail(500);
    await select(0);
    await l("#retry-image:visible").waitFor();
    assert(await l("#download-image").isDisabled());
    await page.waitForTimeout(350);
    assert(count >= 3 && count <= 9, "bounded failure " + count);
    console.log("PASS bounded failure", engine.name(), count);
    await l("#retry-image").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: root + "/" + where + "-retry-" + engine.name() + ".jpg",
      quality: 88,
    });
    fail(500, 0);
    await l("#retry-image").click();
    await ready();
    assert.equal(await l("#artwork-format").inputValue(), "0");
    assert.match(await l("#review").innerText(), /Original · SHA-256 matches/);
    console.log("PASS manual recovery", engine.name());
    for (const [slot, status] of [
      [1, 403],
      [2, 404],
    ]) {
      fail(status);
      await select(slot);
      await l("#review").filter({ hasText: "File check failed" }).waitFor();
      await page.waitForTimeout(550);
      assert(count > 0 && count <= 3, "no retries " + count);
      assert(await l("#retry-image").isHidden());
      assert(await l("#download-image").isDisabled());
      console.log("PASS permanent failure", engine.name(), status, count);
    }
    fail(500);
    await select(1);
    await page
      .waitForResponse(
        (r) => r.status() === 500 && r.url().endsWith("/archivePart"),
        { timeout: 2000 },
      )
      .catch(() => assert(count));
    fail(500, 0);
    await select(2);
    await ready();
    await page.waitForTimeout(1200);
    assert((await l("#review").innerText()).includes(file.sha));
    assert(await l("#retry-image").isHidden());
    console.log("PASS superseded read", engine.name());
  } finally {
    await b.close();
  }
}
(async () => {
  for (const e of [chromium, webkit]) await test(e);
})();
