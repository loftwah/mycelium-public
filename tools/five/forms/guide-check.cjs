const { chromium, webkit } = require("playwright"),
  assert = require("assert/strict"),
  fs = require("fs");
const { open } = require(process.env.PAPERWORK_HOST);
const [base, engine = "chromium"] = process.argv.slice(2);
const mobile = engine === "webkit";
(async () => {
  const b = await (mobile ? webkit : chromium).launch();
  try {
    const { page, f, traffic, errors } = await open(
      b,
      base,
      "local",
      mobile ? 390 : 1280,
    );
    const l = (s) => f.locator(s).first();
    const pick = (loc) => (mobile ? loc.press("Enter") : loc.click());
    const click = (s) => pick(l(s));
    const guide = l("#paperwork-guide");
    const link = (text) => pick(guide.getByText(text, { exact: true }).first());
    const current = (name) =>
      f.waitForFunction(
        (v) => document.getElementById("filename").textContent === v,
        name,
        { timeout: 8500 },
      );
    const sample = (file) =>
      process.env.PAPERWORK_ORIGINAL + "/public/examples/" + file;
    const download = async (action, name) => {
      const [d] = await Promise.all([
        page.waitForEvent("download", { timeout: 13000 }),
        action(),
      ]);
      assert(
        fs.readFileSync(await d.path()).equals(fs.readFileSync(sample(name))),
        name,
      );
      console.log("matched", name);
    };
    const show = async () => {
      await click("#more-actions");
      await pick(
        f
          .locator("a[aria-haspopup=dialog]:visible")
          .filter({ hasText: "Help & privacy" })
          .last(),
      );
      await guide.waitFor();
    };
    await guide.waitFor({ state: "attached" });
    await click("#worked-example");
    await guide.waitFor();
    console.log(
      "guide",
      await guide.evaluate((d) => [d.clientWidth, d.scrollWidth, d.scrollTop]),
      errors,
    );
    assert(await guide.evaluate((d) => d.clientWidth === d.scrollWidth));
    assert(await guide.locator("#garden").isVisible());
    await page.context().setOffline(true);
    await download(
      () => link("Download the saved PDF"),
      "garden-completed.pdf",
    );
    await download(
      () => link("Download a fictional signature PNG"),
      "fictional-signature.png",
    );
    await download(() => link("Download a flat sample form"), "flat-form.pdf");
    await download(
      () => link("Download the demo PNG"),
      "demo-signature-transparent.png",
    );
    await link("Try the garden form");
    await current("Garden form.pdf");
    for (const [file, label, name] of [
      ["garden-form.pdf"],
      ["garden-completed.pdf", "Edit the saved example", "Garden example.pdf"],
      [
        "moss-workshop-ballot.pdf",
        "Fill the Linkarooie workshop ballot",
        "Moss workshop ballot.pdf",
      ],
      [
        "paperwork-lab.pdf",
        "Try the four-page synthetic lab form",
        "Paperwork Lab.pdf",
      ],
    ]) {
      if (label) {
        await show();
        await link(label);
        await current(name);
      }
      await click("#more-actions");
      await download(() => click("#download-original"), file);
    }
    const field = l("[data-field=full_name]");
    await field.fill("Casey Example");
    await field.press("Tab");
    await show();
    await link("Try the garden form");
    await click("#cancel-replace");
    assert.equal(await field.inputValue(), "Casey Example");
    await show();
    await link("Try the garden form");
    await click("#confirm-replace");
    await current("Garden form.pdf");
    assert.deepEqual(errors, []);
    assert(!traffic.some(([method, allowed]) => method !== "GET" || !allowed));
    console.log(
      "PASS offline help, original samples, cancel and replace",
      engine,
    );
    await page.close();

    for (const route of [
      "#sample",
      "#pictured-sample",
      "#import-help-sample",
      "local",
      "video",
    ]) {
      const { page, f, traffic, errors } = await open(
        b,
        base,
        "local",
        mobile ? 390 : 1280,
      );
      await f.locator("#paperwork-guide").waitFor({ state: "attached" });
      const click = (selector) =>
        f
          .locator(selector)
          .first()
          [mobile ? "press" : "click"](...(mobile ? ["Enter"] : []));
      page.setDefaultTimeout(9000);
      if (route === "video") {
        await click("#worked-example");
        const video = f.locator("#paperwork-guide video");
        await video.scrollIntoViewIfNeeded();
        await f.waitForSelector("#paperwork-guide video[src]");
        const playback = await video.evaluate(async (v) => {
          v.muted = true;
          return Promise.race([
            v
              .play()
              .then(() => [v.videoWidth, v.videoHeight])
              .catch((e) => [e.name, v.error?.message]),
            new Promise((r) => setTimeout(() => r("timeout"), 6500)),
          ]);
        });
        console.log("video", playback);
        assert.deepEqual(playback, [768, 960]);
        await page.keyboard.press("Escape");
        await f.locator("#paperwork-guide").waitFor({ state: "hidden" });
        console.log("focus", await f.evaluate(() => document.activeElement.id));
        await f.waitForSelector("#paperwork-guide video[src]", {
          state: "detached",
        });
        assert(await video.evaluate((v) => v.paused));
        assert.equal(
          await f.evaluate(() => document.activeElement.id),
          "worked-example",
        );
      } else {
        await page.context().setOffline(true);
        if (route === "local") {
          await f.setInputFiles(
            "#pdf-file",
            process.env.PAPERWORK_FIXTURES +
              "/paperwork-lab-interactive-mixed.pdf",
          );
          await f.locator("[data-field=full_name]").waitFor();
        } else {
          if (route === "#import-help-sample")
            await f.setInputFiles(
              "#pdf-file",
              process.env.PAPERWORK_FIXTURES + "/negative-truncated.pdf",
            );
          await f.locator(route).waitFor({ timeout: 6500 });
          await click(route);
          await f.waitForFunction(
            () =>
              document.querySelector("#filename").textContent ===
              "Garden form.pdf",
            null,
            { timeout: 7500 },
          );
        }
        console.log("PASS", route, await f.locator("#status").textContent());
      }
      assert.deepEqual(errors, []);
      assert(
        !traffic.some(([method, allowed]) => method !== "GET" || !allowed),
      );
      await page.close();
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.log(e.message.slice(0, 430));
  process.exitCode = 1;
});
