const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("fs"),
  crypto = require("crypto");
const [r, where] = process.argv.slice(2);
const rid = JSON.parse(fs.readFileSync(r + "/local.log")).active;
const { open } = require(process.env.PROFILE_HOST);
const sample = process.env.POSTER_CLUB;
const read = (f) => JSON.parse(fs.readFileSync(f));
const hash = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
(async () => {
  for (const engine of [chromium, webkit]) {
    const b = await engine.launch();
    let a,
      step = "open";
    const dir = r + "/" + where + "-" + engine.name();
    fs.mkdirSync(dir, { recursive: true });
    try {
      a = await open(b, rid);
      const { page, f, call } = a;
      const before = await call("loadProfile", {});
      assert(before.status === 200 && !before.profile && !before.shownHandle);
      if (engine === webkit)
        await page.setViewportSize({ width: 390, height: 844 });
      const L = (k) => f.locator("#lk-" + k),
        click = (k) => L(k).click(),
        shot = (k) =>
          page.screenshot({ path: dir + "/" + k + ".jpg", quality: 92 });
      const file = async (k, tag) => {
        const [dl] = await Promise.all([
          page.waitForEvent("download", { timeout: 7000 }),
          click(k),
        ]);
        await dl.saveAs(dir + "/" + tag);
        return dl.suggestedFilename();
      };
      const ready = async () => {
        await f.waitForFunction(
          () =>
            document.querySelector("#lk-card-apply") ||
            document.querySelector("#lk-status.error"),
          null,
          { timeout: 8000 },
        );
        if (!(await L("card-apply").isVisible()))
          throw Error(await L("status").innerText());
      };
      await click("studio");
      await click("tab-files");
      await L("import").setInputFiles(sample);
      await click("confirm");
      await click("tab-pictures");
      const image = f.locator("[data-slot=shareImage] img");
      const current = await image.getAttribute("src");
      step = "snapshot";
      assert.equal(
        await file("card-snapshot", "profile-snapshot.json"),
        "profile-snapshot.json",
      );
      const seed = read(dir + "/profile-snapshot.json");
      assert.deepEqual(Object.keys(seed).sort(), [
        "format",
        "profile",
        "text",
        "version",
      ]);
      assert.equal(seed.text.name, "Poster Club");
      assert.equal(seed.text.handle, "poster-club");
      for (const mode of [
        "typography",
        "portrait",
        "editorial",
        "music",
        "artwork",
      ]) {
        step = mode;
        await L("card-layout").selectOption(mode);
        await click("card-render");
        await ready();
        assert(await L("card-apply").isEnabled());
        assert(
          await L("card-studio").evaluate(
            (x) => x.scrollWidth <= x.clientWidth + 1,
          ),
        );
        await L("card-apply").scrollIntoViewIfNeeded();
        await shot(mode);
        const name = await file("card-png", mode + ".png");
        assert.equal(
          name,
          "profile-" +
            hash(fs.readFileSync(dir + "/" + mode + ".png")) +
            ".png",
        );
        assert.equal(await file("card-zip", mode + ".zip"), "profile-card.zip");
        if (mode === "typography" && process.env.CARD_BURST === "1") {
          const baseline = hash(fs.readFileSync(dir + "/" + mode + ".zip"));
          for (let i = 0; i < 12; i++) {
            const [download] = await Promise.all([
              page.waitForEvent("download", { timeout: 9000 }),
              click("card-zip"),
            ]);
            assert.equal(download.suggestedFilename(), "profile-card.zip");
            assert.equal(hash(fs.readFileSync(await download.path())), baseline);
          }
          console.log("Verified 12 repeated ZIPs", engine.name());
        }
        await click("card-cancel");
        assert.equal(await image.getAttribute("src"), current);
        console.log("PASS", engine.name(), mode);
      }
      const load = (path) => L("card-open").setInputFiles(path);
      step = "tamper";
      const bad = fs.readFileSync(dir + "/editorial.zip");
      bad[240] ^= 1;
      await load({ name: "bad.zip", mimeType: "application/zip", buffer: bad });
      await f.waitForSelector("#lk-status.error");
      assert.equal(await image.getAttribute("src"), current);
      assert.equal(await L("card-apply").count(), 0);
      step = "apply";
      await load(dir + "/editorial.zip");
      await L("card-apply").waitFor({ timeout: 8000 });
      await click("card-apply");
      const adopted = await image.getAttribute("src");
      assert.notEqual(adopted, current);
      await click("undo");
      assert.equal(await image.getAttribute("src"), current);
      await click("redo");
      assert.equal(await image.getAttribute("src"), adopted);
      await click("tab-config");
      await L("title").fill("Different club");
      await click("tab-pictures");
      await load(dir + "/editorial.zip");
      await L("card-message")
        .filter({ hasText: "different profile text" })
        .waitFor({ timeout: 6000 });
      assert.equal(await image.getAttribute("src"), adopted);
      assert.equal(await L("card-apply").count(), 0);
      await shot("mismatch");
      assert.deepEqual(await call("loadProfile", {}), before);
      console.log(
        "PASS",
        engine.name(),
        "tamper, adopt, undo, redo, mismatch, saved profile unchanged",
      );
    } catch (e) {
      console.log("FAIL", engine.name(), step, e.stack.slice(0, 490));
      if (a && step !== "open")
        await a.page.screenshot({ path: dir + "/error.jpg" });
      process.exitCode = 1;
    } finally {
      await b.close();
    }
  }
})();
