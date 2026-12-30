const launchBrowser = require("../browser-check.cjs");
// Run separately from the app checks. Never correct a bad coordinate in the app.
const { webkit, chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  for (const engine of [webkit, chromium]) {
    const b = await launchBrowser(engine);
    try {
      for (const touch of [false, true]) {
        const page = await b.newPage({
          viewport: { width: 1300, height: 950 },
          hasTouch: touch,
        });
        await page.setContent(
          '<button style="position:fixed;left:300px;top:730px;width:180px;height:56px">Search</button>',
        );
        await page.evaluate(() => {
          window.observed = [];
          document.addEventListener("pointerdown", (e) =>
            window.observed.push([
              e.target.tagName,
              e.clientX,
              e.clientY,
              e.isTrusted,
            ]),
          );
        });
        if (touch) await page.touchscreen.tap(390, 758);
        else await page.mouse.click(390, 758);
        const actual = await page.evaluate(() => window.observed);
        console.log(engine.name(), touch ? "touch" : "mouse", actual);
        try {
          assert.deepEqual(actual, [["BUTTON", 390, 758, true]]);
        } catch {
          process.exitCode = 1;
        }
        await page.close();
      }
    } finally {
      await b.close();
    }
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
