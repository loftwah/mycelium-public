const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const [root, target] = process.argv.slice(2);
const rid = JSON.parse(fs.readFileSync(root + "/spin/local.log")).active;
const open = require(process.env.SPIN_HOST).open;
(async () => {
  const a = await chromium.launch(),
    b = await webkit.launch();
  const name = "Rehearsal " + crypto.randomUUID().slice(0, 8);
  let call;
  async function editor(browser) {
    const session = await open(browser, rid);
    const { page, f } = session;
    if (browser === b) await page.setViewportSize({ width: 390, height: 844 });
    const field = (s) => f.locator("[data-auto-" + s + "]"),
      click = (s) => field(s).click(),
      q = f.locator("[name=question]");
    await f.locator("[name=bestOf]").selectOption("3");
    await f.locator("[data-edit-choices]").click();
    await f.locator("details.wheel-recovery > summary").click();
    await field("status")
      .filter({ hasText: /No recovery draft|Preview the saved draft/ })
      .waitFor();
    return {
      ...session,
      field,
      click,
      q,
      wait: (text) => field("status").filter({ hasText: text }).waitFor(),
    };
  }
  try {
    const x = await editor(a);
    call = x.call;
    const get = () => call("getRecovery", {});
    assert.equal((await get()).status, 404, "Existing draft preserved");
    await x.q.fill(name);
    await x.f.locator("[data-control=label]").first().fill("");
    await x.f.locator("[data-control=label]").nth(1).fill("Moss");
    await x.f
      .getByRole("checkbox", { name: "Include Moss", exact: true })
      .uncheck();
    await x.page.waitForTimeout(850);
    assert.equal((await get()).status, 404);
    await x.click("start");
    await x.wait("Saved to your account");
    const first = await get();
    assert.equal(first.status, 200);
    const v = JSON.parse(first.record);
    assert.equal(v.preferences, null);
    assert.equal(v.area, null);
    assert.equal(v.wheel.choices[0].label, "");
    assert.equal(v.wheel.choices[1].enabled, false);
    assert.equal(v.wheel.bestOf, "3");
    console.log(
      "PASS opt-in only, blank and disabled choices, rounds and private fields",
    );
    for (const s of [" one", " two", " three"]) await x.q.fill(name + s);
    await x.wait("Saved to your account");
    const second = await get();
    assert.notEqual(first.revision, second.revision);
    assert.equal(JSON.parse(second.record).wheel.question, name + " three");
    const y = await editor(b);
    await y.click("preview");
    await y.f.locator("[data-draft-apply]").click();
    assert.equal(await y.q.inputValue(), name + " three");
    assert.equal(await y.f.locator("[name=bestOf]").inputValue(), "3");
    assert(await y.field("stop").isHidden());
    await y.click("start");
    await y.click("yes");
    await y.wait("Saved to your account");
    await y.q.fill(name + " latest");
    await y.wait("Saved to your account");
    const latest = await get();
    assert.equal(JSON.parse(latest.record).wheel.question, name + " latest");
    await y
      .field("stop")
      .evaluate((z) => z.scrollIntoView({ block: "center" }));
    await y.page.screenshot({
      path: root + "/" + target + "-active.jpg",
      quality: 90,
    });
    console.log("PASS rapid edits, fresh WebKit preview and confirmed restart");
    await x.q.fill(name + " stale");
    await x.wait("changed in another window");
    assert.equal(await x.q.inputValue(), name + " stale");
    assert.deepEqual(await get(), latest);
    await y.click("stop");
    await y.q.fill(name + " local");
    await y.page.waitForTimeout(1000);
    assert.deepEqual(await get(), latest);
    console.log(
      "PASS stale writer stopped, open work retained, stop respected",
    );
    if (target === "local") {
      await x.click("refresh");
      await x.wait("Preview the saved draft");
      await x.click("start");
      await x.click("yes");
      await x.wait("Saved to your account");
      const p = "**/methods/saveRecovery";
      await x.page.route(p, (r) =>
        r.fulfill({ status: 503, body: "Interrupted" }),
      );
      await x.q.fill(name + " offline");
      await x.wait("Could not confirm");
      assert(await x.field("stop").isHidden());
      assert.equal(await x.q.inputValue(), name + " offline");
      await x.page.unroute(p);
      assert.equal(
        JSON.parse((await get()).record).wheel.question,
        name + " stale",
      );
      console.log("PASS interrupted save paused without losing local edits");
    }
    await y.click("refresh");
    await y.wait("Preview the saved draft");
    await y.click("clear");
    await y.click("no");
    assert.equal((await get()).status, 200);
    await y.click("clear");
    await y.click("yes");
    await y.wait("Recovery draft cleared");
    assert.equal(await y.q.inputValue(), name + " local");
    assert.equal((await get()).status, 404);
    console.log("PASS cancel and clear, draft still open");
  } finally {
    if (call)
      try {
        const r = await call("getRecovery", {});
        if (
          r.status === 200 &&
          JSON.parse(r.record).wheel.question.startsWith(name)
        )
          await call("clearRecovery", { revision: r.revision });
      } catch {}
    await a.close();
    await b.close();
  }
})();
