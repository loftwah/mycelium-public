const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const { buildSync } = require("../../legacy/node_modules/esbuild");
const content = buildSync({
  entryPoints: [require.resolve("../guest.js")],
  loader: { ".css": "text", ".woff2": "binary" },
  bundle: true,
  format: "iife",
  globalName: "fixture",
  write: false,
}).outputFiles[0].text;
async function test(engine, width) {
  const browser = await engine.launch();
  try {
    const p = await browser.newPage({
      hasTouch: engine === webkit,
      viewport: { width, height: 780 },
    });
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on("pageerror", (err) => errors.push(err.message));
    await p.setContent("<dialog open><main></main></dialog>");
    await p.addScriptTag({ content });
    await p.evaluate(() => {
      let state = "full",
        mine = false;
      window.profileMethod = async (method, input) => {
        if (method === "inviteGuests") {
          if (!mine || input.open !== (state === "paused"))
            throw Error("Invalid invitation change");
          state = input.open ? "full" : "paused";
        }
        return {
          status: 200,
          data: JSON.stringify({ mine, state, invite: "" }),
        };
      };
      window.owner = () => {
        mine = true;
      };
      fixture.guestbook(
        {
          panel: document.querySelector("dialog"),
          root: document.querySelector("main"),
        },
        "fixture",
        2,
      );
    });
    const button = (name) => p.getByRole("button", { name, exact: true });
    const full = p.getByText("This guestbook is full.", { exact: false });
    await full.waitFor();
    assert.equal(await p.locator("form").count(), 0);
    assert.equal(await button("Pause submissions").count(), 0);
    await p.evaluate(() => window.owner());
    await button("Refresh")[engine === webkit ? "tap" : "click"]();
    await button("Pause submissions")[engine === webkit ? "tap" : "click"]();
    await p.getByText("Postcard submissions are paused.").waitFor();
    await button("Accept postcards")[engine === webkit ? "tap" : "click"]();
    await full.waitFor();
    assert.equal(await p.locator("form").count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      width,
      "PASS full visitor, owner pause and reopen with no available spaces",
    );
  } finally {
    await browser.close();
  }
}
test(chromium, 1140)
  .then(() => test(webkit, 390))
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
