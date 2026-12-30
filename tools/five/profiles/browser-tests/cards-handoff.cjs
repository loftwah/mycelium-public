const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("fs");
const [r, where, browser] = process.argv.slice(2);
const dir = r + "/" + where + "-" + browser;
const rid = JSON.parse(fs.readFileSync(r + "/local.log")).active;
const { open } = require(process.env.PROFILE_HOST);
const kit = process.env.LAUNCH_KIT_RELEASE;
const read = (p) => fs.readFileSync(dir + "/" + p);
(async () => {
  const b = await { chromium, webkit }[browser].launch();
  let a,
    step = "signin";
  try {
    a = await open(b, rid);
    const { page } = a,
      origin = new URL(page.url()).origin;
    assert.equal(origin, "https://oyster.example.invalid");
    if (browser === "webkit")
      await page.setViewportSize({ width: 390, height: 844 });
    const go = async (app, rev) => {
      await page.goto(origin + "/apps/" + app + "/");
      for (let i = 0; i < 260; i++) {
        const f = page
          .frames()
          .find((x) => x.url().includes("/ui/" + app + "/" + rev + "/"));
        if (f) return f;
        await page.waitForTimeout(160);
      }
      throw Error("App release missing");
    };
    const shot = (n) =>
      page.screenshot({ path: dir + "/" + n + ".jpg", quality: 92 });
    step = "launch kit";
    const f = await go("launch-kit", kit);
    await f.locator("#export:enabled").waitFor({ timeout: 45000 });
    await f.click("#task-bar [data-task=profile]");
    await f.locator("#card-panel:not([hidden])").waitFor({ timeout: 6000 });
    const L = (s) => f.locator("#card-panel #" + s);
    const file = async (s, name) => {
      const [dl] = await Promise.all([
        page.waitForEvent("download", { timeout: 14000 }),
        L(s).click(),
      ]);
      await dl.saveAs(dir + "/" + name);
    };
    step = "import snapshot";
    await L("recipe").setInputFiles(dir + "/profile-snapshot.json");
    await L("recipe-status")
      .filter({ hasText: /loaded locally/ })
      .waitFor({ timeout: 15000 });
    await L("export-profile").scrollIntoViewIfNeeded();
    await shot("kit-text");
    await file("export-profile", "returned.zip");
    console.log(
      "PASS",
      browser,
      "Launch Kit imported Linkarooie text and returned a card",
    );
    step = "recover zip";
    await L("recipe").setInputFiles(dir + "/editorial.zip");
    await L("recover").waitFor({ timeout: 11000 });
    await L("recover").scrollIntoViewIfNeeded();
    await shot("kit-recover");
    await file("recover", "recovered.png");
    assert(read("recovered.png").equals(read("editorial.png")));
    console.log("PASS", browser, "Launch Kit recovered matching PNG");
    if (where === "remote") {
      step = "back in Linkarooie";
      const profile = await go("maestro-profile", rid);
      const click = (k) => profile.click("#lk-" + k);
      await click("studio");
      await click("tab-files");
      await profile.setInputFiles("#lk-import", process.env.POSTER_CLUB);
      await click("confirm");
      await click("tab-pictures");
      await profile.setInputFiles("#lk-card-open", dir + "/returned.zip");
      await profile.locator("#lk-card-apply").waitFor({ timeout: 11000 });
      await profile.locator("#lk-card-apply").scrollIntoViewIfNeeded();
      await shot("returned");
      await click("card-apply");
      await click("preview");
      await profile.click(".lkr-social-preview summary");
      await shot("reader");
      const src = await profile
        .locator(".lkr-social-preview img")
        .getAttribute("src");
      assert(src.startsWith("data:image/jpeg"));
      assert.equal(
        src,
        await profile.locator("[data-slot=shareImage] img").getAttribute("src"),
      );
      console.log(
        "PASS",
        browser,
        "returned card accepted and preview matched",
      );
    }
  } catch (e) {
    if (a && step !== "signin")
      await a.page.screenshot({ path: dir + "/handoff-error.jpg" });
    console.log("FAIL", step, e.stack.slice(0, 450));
    process.exitCode = 1;
  } finally {
    await b.close();
  }
})();
