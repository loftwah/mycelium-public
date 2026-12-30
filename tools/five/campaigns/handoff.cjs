const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  crypto = require("node:crypto");
const [r, where, only] = process.argv.slice(2);
const images = require("./images.json");
const rid = JSON.parse(fs.readFileSync(r + "/share/local.log")).active;
const open = require(process.env.SHARE_HOST).open;
(async () => {
  for (const engine of [chromium, webkit]) {
    if (only && only !== engine.name()) continue;
    const b = await engine.launch();
    let page,
      f,
      step = "open",
      external = 0;
    const dir = r + "/" + where + "-" + engine.name();
    fs.mkdirSync(dir, { recursive: true });
    const L = (k) => f.locator("#campaign-" + k),
      click = (k) => L(k).click();
    const shot = (n) =>
      page.screenshot({ path: dir + "/" + n + ".jpg", quality: 92 });
    const expand = async (k) => {
      if (!(await L(k).evaluate((x) => x.open)))
        await L(k).locator(":scope > summary").click();
    };
    const launch = async () => {
      const a = await open(b, rid);
      page = a.page;
      f = a.f;
      page.on("request", (q) => {
        if (/(^|\.)x\.com$/.test(new URL(q.url()).hostname)) external++;
      });
      if (engine === webkit)
        await page.setViewportSize({ width: 390, height: 844 });
      page.setDefaultTimeout(13000);
      await f.click("#campaigns");
      await L("work").waitFor();
    };
    const select = async (plan) => {
      await L("plan").selectOption(plan);
      await L("work").waitFor();
      await L("channel").selectOption("x");
      await L("work").waitFor();
      await expand("x");
    };
    const file = async (k, name) => {
      const [d] = await Promise.all([
        page.waitForEvent("download", { timeout: 12000 }),
        click(k),
      ]);
      assert.equal(d.suggestedFilename(), name);
      await d.saveAs(dir + "/" + name);
      await page.waitForTimeout(450);
      return fs.readFileSync(dir + "/" + name);
    };
    const load = async (obj) =>
      L("restore").setInputFiles({
        name: "work.json",
        mimeType: "application/json",
        buffer: Buffer.isBuffer(obj) ? obj : Buffer.from(JSON.stringify(obj)),
      });
    try {
      await launch();
      const plans = await L("plan")
        .locator("option")
        .evaluateAll((rows) => rows.map((x) => x.value));
      assert.equal(plans.length, 6);
      const verified = new Set();
      for (const plan of plans) {
        step = plan;
        await select(plan);
        const original = await L("text").inputValue();
        await click("intent");
        const intent = await L("intent-url").inputValue();
        const url = new URL("https://x.com/intent/post");
        url.searchParams.set("text", original);
        assert.equal(intent, url.href);
        const info = await L("source").textContent();
        const asset = Object.values(images).find((x) =>
          info.includes(x.revision),
        );
        assert(asset, info.slice(0, 190));
        assert(await L("image").isEnabled(), await L("format").innerText());
        if (where === "local" && plan === "first-app") {
          const pattern = "**/campaign-originals/" + asset.name;
          const bad = (r) =>
            r.fulfill({ status: 200, body: Buffer.alloc(asset.bytes) });
          await page.route(pattern, bad);
          await click("image");
          await L("media-status")
            .filter({ hasText: "missing or changed" })
            .waitFor();
          await page.unroute(pattern, bad);
          assert.equal(await L("text").inputValue(), original);
          console.log("PASS same-size corrupt image refused");
        }
        const bytes = await file("image", asset.name);
        assert.equal(
          crypto.createHash("sha256").update(bytes).digest("hex"),
          asset.sha256,
        );
        const alt = await file(
          "description",
          asset.name.replace(/\.[^.]+$/, "-alt.txt"),
        );
        assert.equal(alt.toString(), (await L("alt").inputValue()) + "\n");
        verified.add(asset.sha256);
        console.log("PASS original, alt and intent", engine.name(), plan);
      }
      assert.equal(verified.size, 6);
      step = "edit";
      await select("build-break");
      await expand("editor");
      const sample = "Friday #film? 🎞️\nMoss & Pippa + 50% = yes.";
      await L("caption").fill(sample);
      await click("intent");
      const text = await L("text").inputValue();
      assert.equal(
        new URL(await L("intent-url").inputValue()).searchParams.get("text"),
        text,
      );
      assert(text.startsWith(sample));
      await L("other").selectOption("timeout");
      assert(await L("intent").isHidden());
      assert(await L("intent-box").isHidden());
      await L("other").selectOption("budget");
      assert(await L("intent").isHidden());
      await expand("recovery");
      assert(await L("keep").isDisabled());
      const data = await file("backup", "build-break-x-work.json");
      const saved = JSON.parse(data);
      assert.equal(saved.caption, sample);
      assert(saved.check);
      assert.equal(saved.state, "requested");
      await page.context().close();
      step = "fresh context";
      await launch();
      await select("build-break");
      await expand("editor");
      assert.notEqual(await L("caption").inputValue(), sample);
      await L("caption").fill("Keep me");
      await expand("recovery");
      for (const invalid of [
        Buffer.from("{"),
        Buffer.alloc(65537),
        { ...saved, state: "posted" },
        { ...saved, extra: true },
      ]) {
        await load(invalid);
        await L("recovery-note").filter({ hasText: "Cannot open" }).waitFor();
        assert.equal(await L("caption").inputValue(), "Keep me");
      }
      await load({ ...saved, scope: "other" });
      await L("pending").waitFor();
      assert(await L("apply").isHidden());
      assert.equal(
        (await file("earlier", "previous-campaign.txt")).toString(),
        sample,
      );
      await click("cancel");
      await load(data);
      await L("apply").waitFor();
      await click("cancel");
      assert.equal(await L("caption").inputValue(), "Keep me");
      await load(data);
      await L("apply").waitFor();
      await click("apply");
      assert.equal(await L("caption").inputValue(), sample);
      assert(await L("intent").isHidden());
      assert(await L("checked").isVisible());
      await L("checked").scrollIntoViewIfNeeded();
      await shot("check-first");
      await click("checked");
      await click("report-post");
      assert(await L("intent").isHidden());
      await select("top-nine");
      await select("build-break");
      assert(await L("intent").isHidden());
      assert.match(await L("post-state").innerText(), /marked/);
      await click("report-post");
      await click("intent");
      assert.equal(
        new URL(await L("intent-url").inputValue()).searchParams.get("text"),
        text,
      );
      await L("intent-url").scrollIntoViewIfNeeded();
      await shot("intent");
      await expand("editor");
      await L("caption").fill("");
      assert(
        (await L("intent").isDisabled()) && (await L("intent-box").isHidden()),
      );
      assert(
        await L("room").evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      assert.equal(external, 0);
      console.log(
        "PASS edit, file recovery, revision, cancel, timeout, note, undo, no X requests",
        engine.name(),
      );
    } catch (e) {
      console.log("FAIL", step, e.message.slice(0, 340));
      if (page && !page.isClosed()) await shot("fail");
      process.exitCode = 1;
    } finally {
      await b.close();
    }
  }
})();
