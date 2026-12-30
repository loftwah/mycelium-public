// Exercise the shipped reader inside a disposable Oyster installation.
const assert = require("node:assert/strict");
const { open } = require(process.env.LINKAROOIE_HOST);
const { chromium, webkit } = require("playwright");
const release = JSON.parse(
  require("node:fs").readFileSync(process.argv[2]),
).releaseId;
async function run(engine) {
  const browser = await engine.launch();
  try {
    const { page, f } = await open(browser, release);
    assert.equal(new URL(page.url()).hostname, "127.0.0.1");
    await page.setViewportSize({
      width: engine === webkit ? 390 : 1180,
      height: 800,
    });
    const preview = (frame = f) =>
      frame.evaluate(() => {
        const data = window.linkarooie.blank();
        data.config.handle = "reader";
        data.config.title = "Field journal";
        data.cards = ["Music", "Games"].map((group, i) => ({
          id: crypto.randomUUID(),
          title: i ? "Chess" : "Concert",
          group,
          status: "published",
          description: "",
          icon: "link",
          pinned: !i,
          url: "https://example.org/" + i,
        }));
        window.linkarooie.preview(data);
      });
    await preview();
    await f.locator(".lkr-theme:enabled").waitFor();
    const ui = f.locator("dialog.lk-window[open]");
    const nav = ui.getByRole("navigation", { name: "Explore this profile" });
    const toggle = ui.getByRole("button", { name: "Dark theme" });
    assert.equal(await toggle.getAttribute("aria-pressed"), "true");
    await toggle.click();
    assert.equal(
      await ui.locator(".lk-reader").getAttribute("data-theme"),
      "daylight",
    );
    console.log(
      engine.name(),
      await f.evaluate(() => {
        try {
          return localStorage.getItem("linkarooie:reader-theme");
        } catch (e) {
          return e.name;
        }
      }),
    );
    assert.deepEqual(await nav.locator("button").allTextContents(), [
      "Featured",
      "Music",
      "Games",
    ]);
    const music = nav.getByRole("button", { name: "Music" });
    if (engine === webkit) await music.click();
    else await music.press("Enter");
    assert(
      await ui
        .locator('[data-reader-group="Music"] h2')
        .evaluate((h) => h === document.activeElement),
    );
    assert.equal(await ui.locator("[data-gallery-id]").count(), 3);
    const search = ui.locator("[data-reader-search]");
    await search.fill("Concert");
    assert.deepEqual(await nav.locator("button").allTextContents(), [
      "Featured",
      "Music",
    ]);
    assert.equal(
      await ui.locator(".lkr-summary[role=status]").textContent(),
      "1 of 2 items shown",
    );
    await search.fill("nowhere");
    assert(await nav.isHidden());
    await ui.locator("[data-reader-clear]").click();
    assert.equal(
      await ui.locator(".lkr-summary[role=status]").textContent(),
      "",
    );
    assert.equal(await nav.locator("button").count(), 3);
    await ui.getByRole("button", { name: "Close", exact: true }).click();
    await ui.waitFor({ state: "hidden" });
    await preview();
    await f.locator(".lkr-theme:enabled").waitFor();
    assert.equal(await toggle.getAttribute("aria-pressed"), "false");
    const cold = await open(browser, release);
    await preview(cold.f);
    const next = cold.f.locator(".lkr-theme:enabled");
    await next.waitFor();
    assert.equal(await next.getAttribute("aria-pressed"), "false");
    await cold.f.getByRole("button", { name: "Use profile theme" }).click();
    await cold.f.waitForFunction(
      () => document.querySelector(".lkr-theme-note").textContent !== "Saving…",
    );
    assert.equal(await cold.f.locator(".lkr-theme-note").textContent(), "");
    assert.equal(await next.getAttribute("aria-pressed"), "true");
    assert.equal(
      await cold.f.evaluate(
        async () => (await window.readerPreference("read"))?.value,
      ),
      undefined,
    );
    console.log(
      engine.name(),
      "PASS fresh browser context and reset, reader navigation, unique count, clear and theme across reopen",
    );
  } finally {
    await browser.close();
  }
}
(async () => {
  for (const engine of [chromium, webkit]) await run(engine);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
