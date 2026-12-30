const assert = require("node:assert/strict");
const fs = require("node:fs");
const { open } = require(process.env.PAPERWORK_HOST);
const [base, name] = process.argv.slice(2);
const source =
  process.env.PAPERWORK_FIXTURES + "/paperwork-lab-interactive-mixed.pdf";
const mobile = name === "webkit";
(async () => {
  const b = await require("playwright")[name].launch();
  try {
    const { page, f, errors, traffic } = await open(
      b,
      base,
      "local",
      mobile ? 390 : 1280,
    );
    page.setDefaultTimeout(10000);
    const target = (s) => f.locator(s).first();
    const click = (s) =>
      mobile ? target(s).press("Enter") : target(s).click();
    const save = async (s, file) => {
      const [d] = await Promise.all([page.waitForEvent("download"), click(s)]);
      await d.saveAs(base + "/" + name + "-" + file + ".pdf");
      return fs.readFileSync(await d.path());
    };
    const video = target("#paperwork-guide video");
    const openMovie = async () => {
      await click("#worked-example");
      await video.scrollIntoViewIfNeeded();
      await f.waitForSelector("#paperwork-guide video[src]");
      await video.evaluate(async (v) => {
        v.muted = true;
        await v.play();
      });
      await video.evaluate(
        (v) =>
          new Promise((resolve, reject) => {
            const timer = setTimeout(
              () => reject(Error("No playback progress")),
              4000,
            );
            v.addEventListener(
              "timeupdate",
              () => {
                if (v.currentTime > 0) {
                  clearTimeout(timer);
                  resolve();
                }
              },
              { once: true },
            );
          }),
      );
      const info = await video.evaluate((v) => [
        v.videoWidth,
        v.videoHeight,
        v.currentTime,
      ]);
      assert.deepEqual(info.slice(0, 2), [768, 960]);
      assert(info[2] > 0);
      await page.keyboard.press("Escape");
      await f.waitForSelector("#paperwork-guide", { state: "hidden" });
      await f.waitForSelector("#paperwork-guide video[src]", {
        state: "detached",
      });
    };
    let movies = 0;
    page.on("request", (req) => {
      if (req.url().endsWith(".mp4")) movies++;
    });
    await openMovie();
    await page.context().setOffline(true);
    await openMovie();
    assert.equal(movies, 1);
    console.log("PASS guide movie reopened offline after a single request");
    await f.evaluate(() => {
      window.blockedFrames = 0;
      document.addEventListener("securitypolicyviolation", (e) => {
        if (e.effectiveDirective === "frame-src" && e.disposition === "enforce")
          window.blockedFrames++;
      });
    });
    await f.setInputFiles("#pdf-file", source);
    const field = target("[data-field=full_name]");
    for (const [i, value] of ["Casey Example", "Riley Example"].entries()) {
      await field.fill(value);
      await field.press("Tab");
      if (i) assert.equal(await f.locator("#save-print-file").count(), 0);
      if (!(await f.isVisible("#print"))) await click("#more-actions");
      await click("#print");
      await f.waitForFunction(() =>
        document
          .querySelector("#print-advice")
          ?.textContent.includes("blocked"),
      );
      assert.equal(await f.locator("#print-frame").count(), 0);
      assert.equal(await f.evaluate(() => window.blockedFrames), 1);
      assert.match(
        await target("#document-state").getAttribute("title"),
        /blocked/,
      );
      assert.equal(await field.inputValue(), value);
      await click("#print-fallback");
      await f.waitForSelector("#copy-stage canvas");
      assert.equal(await f.locator("#copy-position option").count(), 4);
      const preview = await save("#copy-download", "preview" + i);
      await f.waitForSelector("#copy-preview", { state: "hidden" });
      if (i === 0) {
        await f.evaluate(() => {
          window.realSave = window.saveToHost;
          window.saveToHost = async () => {
            throw Error("simulated refusal");
          };
        });
        await click("#save-print-file");
        await f.waitForFunction(() =>
          document
            .querySelector("#status")
            .textContent.includes("not confirmed"),
        );
        assert.equal(await field.inputValue(), value);
        await f.evaluate(() => {
          window.saveToHost = window.realSave;
        });
      }
      const print = await save("#save-print-file", "print" + i);
      assert.deepEqual(print, preview);
      console.log("PASS print refusal, preview and matching PDF", i + 1);
    }
    assert.deepEqual(errors, []);
    assert(traffic.every(([method, ok]) => method === "GET" && ok));
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.stack.slice(0, 460));
  process.exitCode = 1;
});
