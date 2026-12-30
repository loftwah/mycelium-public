// Hold the editor script independently of the optional example images.
const assert = require("node:assert/strict");
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin = "http://127.0.0.1:" + (Number(process.env.PREVIEW_PORT) || 19476);

async function test(engine, touch) {
  const browser = await engine.launch();
  const script = Promise.withResolvers(), artwork = Promise.withResolvers();
  try {
    const page = await browser.newPage({
      viewport: { width: touch ? 390 : 1200, height: 860 }, hasTouch: touch,
    });
    page.setDefaultTimeout(12000);
    let held = 0;
    await page.route("**/*", async route => {
      const req = route.request();
      if (new URL(req.url()).origin !== origin) return route.abort();
      if (req.resourceType() === "script") { held++; await script.promise; }
      if (req.url().includes("night-signal-optional-art")) await artwork.promise;
      await route.continue();
    });
    await page.goto(origin + "/launch-kit/", {waitUntil: "commit"});
    const nav = page.locator("#task-bar .task-nav");
    await nav.waitFor();
    assert.equal(await nav.locator("button:disabled").count(), 4);
    assert.equal(await page.locator("#sample-progress").innerText(), "Opening editors…");
    assert(held > 0);
    script.resolve();
    const profile = nav.locator("[data-task=profile]:enabled");
    await profile.waitFor();
    assert.equal(await nav.locator("button:enabled").count(), 4);
    if (touch) await profile.tap();
    else { await profile.focus(); await page.keyboard.press("Enter"); }
    const name = page.locator("#card-panel [name=name]");
    await name.fill("First edit");
    assert.equal(await profile.getAttribute("aria-pressed"), "true");
    await page.getByText("Preparing examples for offline use…").waitFor();
    artwork.resolve();
    await page.getByText("Examples ready offline").waitFor();
    await nav.locator("[data-task=help]").click();
    await page.locator("#resume-task").click();
    assert.equal(await name.inputValue(), "First edit");
    console.log(engine.name(), "PASS delayed script, first", touch ? "tap" : "Enter", "and retained edit");
  } finally {
    script.resolve(); artwork.resolve();
    await browser.close();
  }
}
(async () => { await test(chromium, false); await test(webkit, true); })()
  .catch(error => { console.error(error); process.exitCode = 1; });
