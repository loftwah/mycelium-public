const { chromium, webkit } = require("playwright");
const launch = require("../browser-check.cjs");
const { open } = require("./local.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const rid = JSON.parse(fs.readFileSync(process.argv[2])).releaseId;
const css = fs.readFileSync(
  process.env.APP_COMPOSER + "/public/brand/maestro-palette.css",
  "utf8",
);
const tokens = css
  .split("@media")[0]
  .split("}")
  .slice(0, 2)
  .map((rule) =>
    Object.fromEntries(
      Array.from(rule.matchAll(/(--maestro-[-a-z]+):\s*([^;]+);/g), (m) => [
        m[1],
        m[2],
      ]),
    ),
  );
async function check(engine) {
  const browser = await launch(engine);
  try {
    const { f } = await open(browser, rid);
    const toggle = f.locator("#theme-toggle");
    await toggle.waitFor();
    const initial = await toggle.getAttribute("aria-pressed");
    assert(["true", "false"].includes(initial));
    for (const index of [0, 1, 2]) {
      const dark = (initial === "true") !== (index === 1);
      const expected = tokens[Number(dark)];
      assert.equal(Object.keys(expected).length, 8);
      assert.equal(await toggle.getAttribute("aria-pressed"), String(dark));
      const actual = await f.evaluate((keys) => {
        const style = getComputedStyle(document.documentElement);
        return Object.fromEntries(
          keys.map((key) => [key, style.getPropertyValue(key).trim()]),
        );
      }, Object.keys(expected));
      assert.deepEqual(actual, expected);
      if (index !== 2) await toggle.press("Enter");
    }
    console.log(
      engine.name(),
      rid,
      "PASS all eight Maestro colours in both themes and return",
    );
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
