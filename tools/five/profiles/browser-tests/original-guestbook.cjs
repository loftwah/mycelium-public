// Run the owning Guestbook form and client unmodified with networking denied.
// Use a trusted local checkout of creator-hub-guestbook at 8b87470.
const { buildSync } = require("../../legacy/node_modules/esbuild");
const assert = require("node:assert/strict");
const fs = require("node:fs");
module.exports = async function roundTrip(browser, full) {
  const bundle = (entry, globalName) =>
    buildSync({
      absWorkingDir: process.env.ORIGINAL_GUESTBOOK,
      entryPoints: [entry],
      bundle: true,
      format: "iife",
      globalName,
      write: false,
    }).outputFiles[0].text;
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  try {
    const requests = [];
    await page.route("**/*", (r) => {
      requests.push(r.request().url());
      return r.abort();
    });
    await page.addScriptTag({
      content: bundle("src/reference-postcard.ts", "original"),
    });
    await page.evaluate(() => {
      document.body.innerHTML = window.original.referencePostcard();
    });
    await page.addScriptTag({
      content: bundle("src/browser/reference-postcard.ts"),
    });
    const q = (s) => page.locator(s);
    await q("#draft-options summary").click();
    await q("#open-draft").setInputFiles({
      name: "mara-postcard.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(full)),
    });
    await q("#draft-status").filter({ hasText: "Draft opened" }).waitFor();
    assert.equal(await q("#postcard-message").inputValue(), full.message);
    assert.equal(await q("#photo-position").inputValue(), "100");
    assert(await q("#photo-fill").isChecked());
    assert.equal(await q("input[name=consent]").isChecked(), false);
    await q("#postcard-message").fill("Reply from the original editor");
    await q("#photo-position").press("Home");
    const [saved] = await Promise.all([
      page.waitForEvent("download"),
      q("#save-draft").click(),
    ]);
    const back = JSON.parse(fs.readFileSync(await saved.path()));
    assert.equal(back.position, 0);
    assert.equal(back.message, "Reply from the original editor");
    assert.equal(back.alias, full.alias);
    assert.deepEqual(requests, []);
    return back;
  } finally {
    await page.close();
  }
};
