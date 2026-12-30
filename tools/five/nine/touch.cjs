const launchBrowser = require("../browser-check.cjs");
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const { open } = require("./local.cjs");
const rid = JSON.parse(
  require("node:fs").readFileSync(process.argv[2]),
).releaseId;
const touch = process.env.TEST_MOUSE !== "1";
const press = (button) => (touch ? button.tap() : button.click());
async function test(engine) {
  const b = await launchBrowser(engine);
  try {
    const { page, f } = await open(b, rid, { touch });
    page.setDefaultTimeout(5500);
    const find = (s) => f.locator("[data-" + s + "]");
    for (let i = 0; i < 9; i++) {
      const album = i % 2 === 0;
      await press(find("nine-find-first"));
      await find("music-query").waitFor();
      assert.equal(await find("music-target-choice").inputValue(), String(i));
      await press(
        f.locator("[data-music-kind=" + (album ? "album" : "game") + "]"),
      );
      if (i < 7) {
        await find("music-query").fill(album ? "goldberg" : "anar");
        await press(find("local-covers").locator("button"));
      } else {
        await find("music-paste").fill(
          album
            ? "https://music.apple.com/us/album/bach-goldberg-variations/1162185845"
            : "https://www.wikidata.org/wiki/Q114540914",
        );
        await press(find("music-paste-form").locator("button").first());
      }
      await f
        .locator("[data-nine-preview] [data-covered]")
        .nth(i)
        .waitFor({ state: "attached" });
      assert.equal(
        await find("object").nth(i).inputValue(),
        album ? "The Open Goldberg Variations" : "Anarch",
      );
      console.log(engine.name(), "tile", i + 1);
    }
    const credits = await find("cover-linked").textContent();
    assert.equal(credits.split("CC0 1.0").length, 10);
    assert.match(credits, /McGuire/);
    assert.match(credits, /Drummyfish/);
    console.log(
      engine.name(),
      rid,
      "PASS",
      touch ? "touch" : "mouse",
      page.viewportSize(),
      "nine positions, two works, credits",
    );
  } finally {
    await b.close();
  }
}
test(chromium)
  .then(() => test(webkit))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
