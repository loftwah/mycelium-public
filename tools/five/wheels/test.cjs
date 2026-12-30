const { chromium, webkit } = require("playwright"),
  fs = require("fs"),
  assert = require("node:assert/strict");
const [r, where, only] = process.argv.slice(2),
  rid = JSON.parse(fs.readFileSync(r + "/spin/local.log")).active;
const open = require(process.env.SPIN_HOST).open;
(async () => {
  for (const engine of [chromium, webkit]) {
    if (only && only !== engine.name()) continue;
    const b = await engine.launch(),
      tag = r + "/" + where + "-" + engine.name();
    let f, p, step;
    const l = (k) => f.locator("[data-" + k + "]"),
      click = (k) => l(k).click();
    const q = () => f.locator("[name=question]"),
      count = () => l("saved-wheels").locator("option").count();
    const wait = async (text) =>
      l("wheel-note").filter({ hasText: text }).waitFor();
    const load = async (data) =>
      l("wheel-input").setInputFiles({
        name: "spin-wheels.json",
        mimeType: "application/json",
        buffer: Buffer.from(
          typeof data === "string" ? data : JSON.stringify(data),
        ),
      });
    const launch = async () => {
      const v = await open(b, rid);
      p = v.page;
      f = v.f;
      p.setDefaultTimeout(7500);
      if (engine === webkit)
        await p.setViewportSize({ width: 390, height: 844 });
      if (step === "open") await f.locator("[name=bestOf]").selectOption("3");
      await click("edit-choices");
      const section = f.locator("details.saved-wheels");
      if (!(await section.evaluate((x) => x.open)))
        await section.locator("summary").click();
      await l("wheel-open").waitFor();
      assert.equal(await count(), 1);
    };
    const shot = async (name) =>
      p.screenshot({ path: tag + "-" + name + ".jpg", quality: 90 });
    try {
      step = "open";
      await launch();
      step = "edit";
      await q().fill("Friday lunch?");
      const first = f.locator("[data-control=label]").first();
      await first.fill("Moss café");
      const check = f.getByRole("checkbox", { name: "Include Moss café" });
      await check.uncheck();
      await f.click("details.choice-editor > summary");
      await l("show-order").check();
      await f.click("details.choice-editor > summary");
      await f.locator("[data-control=down]").first().click();
      await click("save-wheel");
      assert.equal(await count(), 2, await l("editor-message").innerText());
      await click("duplicate-wheel");
      assert.equal(await count(), 3);
      await q().fill("Saturday lunch?");
      await click("save-wheel");
      assert.equal(await count(), 3);
      step = "download";
      const [d] = await Promise.all([
        p.waitForEvent("download"),
        click("wheel-download"),
      ]);
      assert.equal(d.suggestedFilename(), "spin-wheels.json");
      const file = tag + ".json";
      await d.saveAs(file);
      const data = JSON.parse(fs.readFileSync(file));
      assert.equal(data.wheels.length, 2);
      assert.deepEqual(data.wheels[0].draft.choices[1], {
        label: "Moss café",
        enabled: false,
      });
      assert.equal(data.wheels[0].title, "Saturday lunch?");
      await p.context().close();
      step = "recover";
      await launch();
      await q().fill("Keep this draft");
      await load("{");
      await wait("Cannot open");
      await load({ ...data, secret: "test" });
      await wait("Cannot open");
      await load({
        format: data.format,
        wheels: [data.wheels[0], data.wheels[0]],
      });
      await wait("Cannot open");
      await load(" ".repeat(2 * 1024 * 1024 + 1));
      await wait("Cannot open");
      await load(data);
      await l("wheel-apply").waitFor();
      await shot("preview");
      await click("wheel-cancel");
      assert.equal(await count(), 1);
      await load(data);
      await click("wheel-apply");
      assert.equal(await count(), 3);
      assert.equal(await q().inputValue(), "Keep this draft");
      await load(data);
      await wait("already here");
      await l("saved-wheels").selectOption({ index: 1 });
      assert.equal(await q().inputValue(), "Saturday lunch?");
      assert.equal(await f.locator("[name=bestOf]").inputValue(), "3");
      assert.equal(
        await f.locator("[data-control=label]").nth(1).inputValue(),
        "Moss café",
      );
      assert(
        !(await f
          .getByRole("checkbox", { name: "Include Moss café" })
          .isChecked()),
      );
      step = "collision";
      await q().fill("Updated");
      await click("save-wheel");
      await load(data);
      await wait("different version");
      await shot("conflict");
      assert.equal(await count(), 3);
      await click("remove-wheel");
      assert.equal(await count(), 2);
      assert.equal(await q().inputValue(), "Updated");
      console.log(
        "PASS",
        engine.name(),
        "save, copy, update, order, series, file, malformed, cancel, reopen, disabled, conflict, remove",
      );
      step = "limit";
      for (let i = 1; i < 24; i++) await click("duplicate-wheel");
      assert.equal(await count(), 25);
      await click("duplicate-wheel");
      assert.match(await l("editor-message").textContent(), /24 saved wheels/);
      await click("remove-wheel");
      await click("save-wheel");
      assert.equal(await count(), 25);
      assert(
        await f
          .locator("details.saved-wheels")
          .evaluate((x) => x.scrollWidth <= x.clientWidth + 1),
      );
      console.log(
        "PASS",
        engine.name(),
        "24 wheels, reject 25, remove, refill, width",
      );
    } catch (e) {
      console.log("FAIL", step, e.message.slice(0, 320));
      if (p && !p.isClosed()) await shot("fail");
      process.exitCode = 1;
    } finally {
      await b.close();
    }
  }
})();
