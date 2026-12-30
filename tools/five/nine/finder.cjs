const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const { open } = require("./local.cjs");
const rid = JSON.parse(
  require("node:fs").readFileSync(process.argv[2]),
).releaseId;
async function check(engine) {
  const browser = await engine.launch();
  try {
    const { page, f } = await open(browser, rid);
    const find = (s) => f.locator("[data-" + s + "]");
    const query = find("music-query");
    const start = find("nine-find-first");
    const match = f.locator("[data-local-covers] button");
    const calls = () => f.evaluate(() => window.providerCalls);
    await f.evaluate(() => {
      window.providerCalls = [];
      const original = window.fetch;
      window.fetch = function (url, ...args) {
        if (String(url).startsWith("https://"))
          window.providerCalls.push(String(url));
        return original.call(window, url, ...args);
      };
    });
    await start.press("Enter");
    await query.fill("Goldberg");
    await match.waitFor();
    await page.waitForTimeout(680);
    assert.deepEqual(await calls(), []);
    await find("auto-search").press("Space");
    await query.fill("https://example.org/private");
    await page.waitForTimeout(690);
    assert.deepEqual(await calls(), []);
    await query.fill("Goldberg");
    await find("music-target-choice").evaluate((el) => {
      el.value = "2";
      el.dispatchEvent(new Event("change"));
    });
    await page.waitForTimeout(690);
    assert.equal(await match.count(), 0);
    assert.deepEqual(await calls(), []);
    await query.fill("Alpha");
    await query.fill("Beta");
    await page.waitForTimeout(840);
    const attempts = await calls();
    assert.equal(attempts.length, 1);
    assert.match(attempts[0], /beta/i);
    await find("auto-search").press("Space");
    await start.press("Enter");
    for (let i = 0; i < 9; i++) {
      if (i) await start.press("Enter");
      const album = i % 2 === 0;
      await f
        .locator("[data-music-kind=" + (album ? "album" : "game") + "]")
        .press("Enter");
      await query.fill(album ? "goldberg" : "anar");
      await match.waitFor();
      if (i < 7) await match.press("Enter");
      else {
        await f.evaluate(
          (href) => {
            document.querySelector("[data-music-paste]").value = href;
            document.querySelector("[data-music-paste-form]").requestSubmit();
          },
          album
            ? "https://music.apple.com/us/album/bach-goldberg-variations/1162185845"
            : "https://www.wikidata.org/wiki/Q114540914",
        );
      }
      await f.waitForFunction(
        (n) =>
          document.querySelectorAll("[data-nine-preview] [data-covered]")
            .length === n,
        i + 1,
      );
      assert.equal(
        await find("object").nth(i).inputValue(),
        album ? "The Open Goldberg Variations" : "Anarch",
      );
    }
    const credits = await find("cover-linked").textContent();
    assert.equal(credits.split("CC0 1.0").length, 10);
    assert.match(credits, /McGuire/);
    assert.match(credits, /Drummyfish/);
    assert.deepEqual(await calls(), attempts);
    console.log(
      engine.name(),
      rid,
      "PASS nine tiles, two exact pastes, credits, private query, retarget and debounce. Provider responses unverified.",
    );
    // Separate race test. Simulate a provider that answers after cancellation.
    await f.evaluate(() => {
      window.pendingSearches = [];
      window.fetch = (url, options) => {
        if (new URL(url).origin !== "https://itunes.apple.com")
          throw Error("Unexpected provider");
        return new Promise((resolve) =>
          window.pendingSearches.push({
            signal: options.signal,
            finish: () =>
              resolve(
                Response.json({
                  results: [
                    {
                      collectionName: new URL(url).searchParams.get("term"),
                      collectionViewUrl:
                        "https://music.apple.com/us/album/example/12345678",
                      artistName: "Test",
                    },
                  ],
                }),
              ),
          }),
        );
      };
    });
    await query.fill("Earlier");
    await find("auto-search").press("Space");
    await f.waitForFunction(() => window.pendingSearches.length === 1);
    await find("music-target-choice").evaluate((el) => {
      el.value = el.value === "0" ? "1" : "0";
      el.dispatchEvent(new Event("change"));
    });
    await query.fill("Current");
    await query.press("Enter");
    await f.waitForFunction(() => window.pendingSearches.length === 2);
    assert(await f.evaluate(() => window.pendingSearches[0].signal.aborted));
    await f.evaluate(() => window.pendingSearches[1].finish());
    await find("music-results").waitFor();
    await f.evaluate(() => window.pendingSearches[0].finish());
    await page.waitForTimeout(680);
    assert.equal(await f.evaluate(() => window.pendingSearches.length), 2);
    const rows = await find("music-results").textContent();
    assert.match(rows, /Current/);
    assert.doesNotMatch(rows, /Earlier/);
    console.log(
      engine.name(),
      "PASS simulated out-of-order responses, explicit submit cancels timer",
    );
  } finally {
    await browser.close();
  }
}
(async () => {
  for (const engine of [chromium, webkit]) await check(engine);
})().catch((e) => {
  console.error(e.stack.slice(0, 770));
  process.exitCode = 1;
});
