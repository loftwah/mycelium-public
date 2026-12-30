const { chromium, webkit } = require("playwright"),
  fs = require("fs"),
  assert = require("node:assert/strict");
const [r, where, only] = process.argv.slice(2),
  id = JSON.parse(fs.readFileSync(r + "/spin/local.log")).active;
const open = require(process.env.SPIN_HOST).open;
(async () => {
  for (const engine of [chromium, webkit]) {
    if (only && only !== engine.name()) continue;
    const b = await engine.launch(),
      tag = r + "/" + where + "-" + engine.name() + "-draft";
    let f,
      p,
      step = "open";
    const l = (k) => f.locator("[data-" + k + "]"),
      d = (k) => l("draft-" + k),
      q = () => f.locator("[name=question]"),
      area = () => f.locator("[name=suburb]"),
      taste = () => f.locator("[data-taste=pizza]");
    const expand = async (obj) => {
      if (!(await obj.evaluate((x) => x.open)))
        await obj.locator(":scope > summary").click();
    };
    const launch = async () => {
      const v = await open(b, id);
      p = v.page;
      f = v.f;
      p.setDefaultTimeout(9200);
      if (engine === webkit)
        await p.setViewportSize({ width: 390, height: 844 });
      if (step === "open") await f.locator("[name=bestOf]").selectOption("3");
      await l("edit-choices").click();
    };
    const draft = () => expand(d("save").locator("xpath=ancestor::details[1]"));
    const shot = (name) =>
      p.screenshot({ path: tag + "-" + name + ".jpg", quality: 90 });
    const check = async (k, text) => d(k).filter({ hasText: text }).waitFor();
    const load = async (data) =>
      d("file").setInputFiles({
        name: "spin-draft.json",
        mimeType: "application/json",
        buffer: Buffer.from(
          typeof data === "string" ? data : JSON.stringify(data),
        ),
      });
    const save = async (suffix) => {
      const [dl] = await Promise.all([
        p.waitForEvent("download"),
        d("save").click(),
      ]);
      assert.equal(dl.suggestedFilename(), "spin-draft.json");
      await dl.saveAs(tag + "-" + suffix + ".json");
      await check("note", "Check your downloads");
      return JSON.parse(fs.readFileSync(tag + "-" + suffix + ".json"));
    };
    try {
      await launch();
      step = "incomplete";
      await expand(l("favourite").locator("xpath=ancestor::details[1]"));
      await l("favourite").click();
      await expand(l("food-ideas"));
      await taste().click();
      await expand(l("area"));
      await area().fill("Exampleville");
      await q().fill("");
      await f.locator("[data-control=label]").first().fill("");
      await f.locator("[data-control=label]").nth(1).fill("Pippa & Moss");
      await f.getByRole("checkbox", { name: "Include Pippa & Moss" }).uncheck();
      await draft();
      const plain = await save("plain");
      assert.equal(plain.preferences, null);
      assert.equal(plain.area, null);
      assert.equal(plain.wheel.question, "");
      assert.equal(plain.wheel.choices[0].label, "");
      assert.deepEqual(plain.wheel.choices[1], {
        label: "Pippa & Moss",
        enabled: false,
      });
      assert.equal(plain.wheel.bestOf, "3");
      assert(!JSON.stringify(plain).includes("Exampleville"));
      await d("prefs").check();
      await d("area").check();
      const all = await save("all");
      assert.equal(all.area, "Exampleville");
      assert.deepEqual(all.preferences.tastes, ["pizza"]);
      assert.deepEqual(all.preferences.favourites, ["fast-food"]);
      assert(!(await d("prefs").isChecked()) && !(await d("area").isChecked()));
      await p.context().close();
      step = "fresh";
      await launch();
      await q().fill("Do not replace");
      await expand(l("area"));
      await area().fill("Current area");
      await draft();
      for (const bad of [
        "{",
        " ".repeat(131073),
        { ...all, token: "unexpected" },
        { ...all, wheel: { ...all.wheel, preset: "__proto__" } },
        { ...all, preferences: { ...all.preferences, tastes: ["unknown"] } },
      ]) {
        await load(bad);
        await check("note", "Cannot open");
        assert.equal(await q().inputValue(), "Do not replace");
      }
      await load(plain);
      await d("cancel").click();
      await load(all);
      await d("apply").waitFor();
      await q().fill("Changed after preview");
      assert(await d("apply").isHidden());
      await load(plain);
      await d("apply").click();
      assert.equal(await q().inputValue(), "");
      assert.equal(await area().inputValue(), "Current area");
      assert.equal(await taste().getAttribute("aria-pressed"), "false");
      await d("back").click();
      assert.equal(await q().inputValue(), "Changed after preview");
      assert.equal(await f.locator("[name=bestOf]").inputValue(), "1");
      console.log(
        "PASS",
        engine.name(),
        "private defaults, optional fields, malformed files, stale preview, cancel, undo",
      );
      step = "personal";
      await load(all);
      await d("apply").waitFor();
      await d("review").evaluate((x) => x.scrollIntoView({ block: "center" }));
      await shot("preview");
      assert(
        await d("review").evaluate((x) => x.scrollWidth <= x.clientWidth + 1),
      );
      await d("apply").click();
      assert.equal(await area().inputValue(), "Exampleville");
      assert.equal(await q().inputValue(), "");
      assert.equal(await f.locator("[name=bestOf]").inputValue(), "3");
      assert.equal(await taste().getAttribute("aria-pressed"), "true");
      assert.equal(await l("favourite").getAttribute("aria-pressed"), "true");
      assert.equal(
        await f.locator("[data-control=label]").first().inputValue(),
        "",
      );
      assert(
        !(await f
          .getByRole("checkbox", { name: "Include Pippa & Moss" })
          .isChecked()),
      );
      await q().fill("Friday lunch?");
      assert(await d("back").isHidden());
      await expand(l("favourite").locator("xpath=ancestor::details[1]"));
      await l("reset").click();
      await l("resume-draft").click();
      assert.equal(await q().inputValue(), "Friday lunch?");
      await d("prefs").check();
      const later = await save("recent");
      assert.deepEqual(later.preferences.recent, ["fast-food"]);
      assert.equal(later.area, null);
      await q().scrollIntoViewIfNeeded();
      await shot("restored");
      console.log(
        "PASS",
        engine.name(),
        "fresh context, blanks, rounds, favourites, area, tastes, recent presets, resume",
      );
    } catch (e) {
      console.log("FAIL", step, e.message.slice(0, 350));
      if (p && !p.isClosed()) await shot("fail");
      process.exitCode = 1;
    } finally {
      await b.close();
    }
  }
})();
