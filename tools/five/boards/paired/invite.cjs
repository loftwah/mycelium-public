const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const rid = JSON.parse(fs.readFileSync(process.argv[2])).releaseId;
async function run(engine) {
  const b = await engine.launch();
  try {
    const { page, f } = await require(process.env.SPIN_HOST).open(b, rid);
    assert.equal(new URL(page.url()).origin, "http://127.0.0.1:19625");
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    if (engine === webkit)
      await page.setViewportSize({ width: 390, height: 844 });
    const l = (k) => f.locator("[data-" + k + "]"),
      press = (k) => l(k).press("Enter");
    await l("edit-choices").click();
    const details = l("draft-save").locator("xpath=ancestor::details[1]");
    if (!(await details.evaluate((e) => e.open)))
      await details.locator(":scope > summary").click();
    const state = () =>
      f.evaluate(() => {
        const root = document.querySelector("[data-spin]");
        return {
          display: root.dataset.display,
          theme: root.dataset.skin,
          quick: document
            .querySelector("[data-game-skip]")
            .getAttribute("aria-pressed"),
          spark: document
            .querySelector("[data-game-spark]")
            .getAttribute("aria-pressed"),
          question: document.querySelector("[name=question]").value,
          rounds: document.querySelector("[name=bestOf]").value,
          area: document.querySelector("[name=suburb]").value,
          choices: [...document.querySelectorAll("[data-control=label]")].map(
            (e) => e.value,
          ),
        };
      });
    const theme = await f.evaluate(() =>
      [...document.querySelectorAll("button[data-skin]")]
        .map((e) => e.dataset.skin)
        .find((t) => t !== "arcade"),
    );
    assert(theme);
    const before = await state();
    const base = "https://spin.loftwah.com/";
    const review = async (url) => {
      await l("invite-url").fill(url);
      await press("invite-check");
    };
    const q = "What next? Café & films",
      entries = ["An evening in", "Road trip", "Local show"];
    const raw =
      base +
      "?display=slots&play=spark&theme=" +
      theme +
      "#" +
      new URLSearchParams({
        wheel: JSON.stringify({ question: q, entries, bestOf: 0 }),
      });
    for (const bad of [
      "https://example.org/?preset=game",
      base + "?session=a",
      base + "?preset=game&board=x",
      base + "?preset=game&preset=weekend",
      base + "?preset=game#mix=%7B",
      base + "?preset=game&theme=invalid",
      base + "#wheel=%7B%7D",
    ]) {
      await review(bad);
      assert(!(await l("draft-review").isVisible()));
      assert.deepEqual(await state(), before);
    }
    for (const url of [
      raw,
      base +
        "?preset=game&rounds=3&display=slots&play=quick#" +
        new URLSearchParams({ mix: JSON.stringify({ q, e: entries }) }),
      base + "?preset=weekend",
    ]) {
      await review(url);
      assert(
        await l("draft-review").isVisible(),
        await l("draft-note").textContent(),
      );
      assert.deepEqual(await state(), before);
      await press("draft-cancel");
      assert.deepEqual(await state(), before);
      await review(url);
      await press("draft-apply");
      const got = await state();
      console.log(
        engine.name(),
        got.display,
        got.theme,
        got.rounds,
        got.quick,
        got.spark,
        got.choices.length,
      );
      assert.equal(got.area, before.area);
      if (url.includes("weekend")) {
        assert.notEqual(got.question, before.question);
        assert.equal(got.display, "wheel");
      } else {
        assert.equal(got.question, q);
        assert.deepEqual(got.choices, entries);
        assert.equal(got.display, "slots");
        assert.equal(got.rounds, url === raw ? "0" : "3");
        assert.equal(got.theme, url === raw ? theme : "arcade");
        assert.equal(url === raw ? got.spark : got.quick, "true");
      }
      await press("draft-back");
      assert.deepEqual(await state(), before);
    }
    await review(raw);
    await l("invite-url").fill("changed");
    assert(!(await l("draft-review").isVisible()));
    assert.deepEqual(await state(), before);
    const sender = await require(process.env.SPIN_HOST).open(b, rid);
    const src = sender.f;
    await src.click("[data-quick-preset=game]");
    await src.click("[data-edit-choices]");
    await src.fill("[name=question]", q);
    await src.click("[data-editor-done]");
    const sent = await src
      .locator("[data-control=label]")
      .evaluateAll((xs) => xs.map((x) => x.value));
    await src.click("[data-share]");
    await src.locator("[data-share-dialog][open]").waitFor();
    const href = await src.inputValue("[data-share-url]");
    await sender.page.close();
    await l("invite-url").fill(href);
    await press("invite-url");
    await press("draft-apply");
    const imported = await state();
    assert.equal(imported.question, q);
    assert.deepEqual(imported.choices, sent);
    await l("editor-done").click();
    await l("spin-now").click();
    await f.waitForSelector("[data-spin-again]:visible:enabled", {
      timeout: 12000,
    });
    const result = await l("result").innerText();
    assert(
      sent.some((label) => result.includes(label)),
      result,
    );
    console.log("PASS sender closed, received and played", sent.length);
    assert.deepEqual(errors, []);
    console.log(
      "PASS",
      engine.name(),
      rid,
      "preview, cancel, undo, preset, mix, wheel, slots, skin, Quick, Spark and invalid invitations",
    );
  } finally {
    await b.close();
  }
}
run(chromium)
  .then(() => run(webkit))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
