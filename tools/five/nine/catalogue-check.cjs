// Diagnostic for the isolated install. Require a browser policy event, since
// the runner itself blocks external traffic and cannot prove live access.
const { chromium, webkit } = require("playwright");
const launch = require("../browser-check.cjs");
const { open } = require("./local.cjs");
const assert = require("node:assert/strict");
const rid = JSON.parse(
  require("node:fs").readFileSync(process.argv[2]),
).releaseId;
const examples = [
  "album",
  "song",
  "book",
  "app",
  "film",
  "series",
  "game",
  "language",
  "album",
];
async function check(engine) {
  const browser = await launch(engine);
  try {
    const { f, page } = await open(browser, rid);
    const find = (x) => f.locator("[data-" + x + "]");
    await find("nine-find-first").press("Enter");
    await find("music-query").waitFor();
    await f.evaluate(() => {
      window.refusals = [];
      document.addEventListener("securitypolicyviolation", (event) => {
        if (
          event.effectiveDirective === "connect-src" &&
          event.disposition === "enforce"
        )
          window.refusals.push(new URL(event.blockedURI).hostname);
      });
    });
    await find("auto-search").press("Space");
    for (const [i, kind] of examples.entries()) {
      await f.locator("[data-music-kind=" + kind + "]").press("Enter");
      const options = find("music-options");
      if (!(await options.evaluate((el) => el.open)))
        await options.locator("summary").press("Enter");
      await find("music-target-choice").selectOption({ value: String(i) });
      assert.equal(await find("music-target-choice").inputValue(), String(i));
      await find("music-query").fill("Example " + (i + 1));
      await f.waitForFunction((i) => window.refusals.length > i, i, {
        timeout: 3000,
      });
      const blocked = await f.evaluate(() => window.refusals);
      const host = ["film", "series", "game", "language"].includes(kind)
        ? "www.wikidata.org"
        : "itunes.apple.com";
      const provider = host === "www.wikidata.org" ? "Wikidata" : "Apple";
      await find("music-status")
        .filter({
          hasText: "This workspace blocks searches on " + provider + ".",
        })
        .waitFor({ timeout: 2500 });
      assert.equal(blocked.length, i + 1);
      assert.equal(blocked[i], host);
      assert.equal(await find("object").nth(i).inputValue(), "");
      console.log(
        engine.name(),
        i + 1,
        kind,
        host,
        "blocked by connect-src",
        await find("music-status").textContent(),
      );
    }
    await page.close();
  } finally {
    await browser.close();
  }
}
(async () => {
  for (const engine of [chromium, webkit]) await check(engine);
})().catch((e) => {
  console.error(e.stack.slice(0, 650));
  process.exitCode = 1;
});
