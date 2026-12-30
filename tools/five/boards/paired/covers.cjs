const fs = require("node:fs");
const assert = require("node:assert/strict");
const { chromium, webkit } = require("playwright");
const covers = Object.keys(require("../../explorer/covers.json"));
const posters = Object.keys(require("./invitations.json"));
const rid = JSON.parse(fs.readFileSync(process.argv[2])).releaseId;
async function run(engine) {
  const browser = await engine.launch();
  try {
    const { page, f } = await require(process.env.SPIN_HOST).open(browser, rid);
    assert.equal(new URL(page.url()).hostname, "127.0.0.1");
    if (engine === webkit)
      await page.setViewportSize({ width: 390, height: 870 });
    await f.click("[data-browse-wheels]");
    const search = f.locator("[data-library] input[type=search]");
    await search.fill("sitcoms");
    await f
      .locator('[data-library] [data-id="sitcoms"] img')
      .evaluate((img) => {
        img.loading = "eager";
        return img.decode();
      });
    await f.locator('[data-library] [data-id="sitcoms"]').click();
    assert((await f.inputValue("[name=question]")).length > 0);
    const failures = await f.evaluate(
      async ({ covers, posters }) => {
        const failed = [];
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 2;
        for (const path of [...covers, ...posters]) {
          const img = new Image();
          if (path.endsWith(".jpg")) img.crossOrigin = "anonymous";
          img.src = window.spinCoverIndex[path] || "." + path;
          try {
            await img.decode();
            if (path.endsWith(".jpg")) {
              canvas.width = 2;
              const ctx = canvas.getContext("2d");
              ctx.drawImage(img, 0, 0, 2, 2);
              ctx.getImageData(0, 0, 2, 2);
            }
          } catch (err) {
            failed.push([path, err.name]);
          }
          img.removeAttribute("src");
        }
        return failed;
      },
      { covers, posters },
    );
    assert.deepEqual(failures, []);
    console.log(
      "PASS",
      engine.name(),
      covers.length,
      "library covers and",
      posters.length,
      "canvas-readable invitation images",
    );
  } finally {
    await browser.close();
  }
}
run(chromium)
  .then(() => run(webkit))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
