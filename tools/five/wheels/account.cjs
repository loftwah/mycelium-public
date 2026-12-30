const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const [root, target] = process.argv.slice(2);
const rid = JSON.parse(fs.readFileSync(root + "/spin/local.log")).active;
const open = require(process.env.SPIN_HOST).open;
(async () => {
  const a = await chromium.launch(),
    b = await webkit.launch();
  const created = new Set();
  let call;
  async function editor(browser) {
    const session = await open(browser, rid);
    const { page, f } = session;
    if (browser === b) await page.setViewportSize({ width: 390, height: 844 });
    const field = (s) => f.locator("[data-copy-" + s + "]"),
      click = (s) => field(s).click(),
      q = f.locator("[name=question]");
    await f.locator("[name=bestOf]").selectOption("3");
    await f.locator("[data-edit-choices]").click();
    const expand = async (node) => {
      if (!(await node.evaluate((x) => x.open)))
        await node.locator(":scope > summary").click();
    };
    await expand(f.locator("details.oyster-wheels"));
    await field("status")
      .filter({ hasText: /Choose a copy|No copies/ })
      .waitFor();
    return {
      ...session,
      field,
      click,
      q,
      expand,
      wait: (text) => field("status").filter({ hasText: text }).waitFor(),
    };
  }
  try {
    const x = await editor(a);
    call = x.call;
    const before = (await call("myWheels", {})).items;
    assert(before.length <= 22);
    const name = "Friday rehearsal " + Math.floor(Math.random() * 1000000);
    await x.expand(x.f.locator("[data-area]"));
    await x.f.locator("[name=suburb]").fill("Exampleville");
    await x.q.fill(name);
    await x.f.locator("[data-control=label]").first().fill("");
    await x.f.locator("[data-control=label]").nth(1).fill("Moss");
    await x.f
      .getByRole("checkbox", { name: "Include Moss", exact: true })
      .uncheck();
    await x.click("add");
    await x.wait("Copy saved");
    const id = await x.field("id").inputValue();
    assert(id && !before.some((row) => row.id === id));
    created.add(id);
    const fetchCopy = async (id) =>
      JSON.parse((await call("openWheel", { id })).record);
    const plain = await fetchCopy(id);
    assert.equal(plain.preferences, null);
    assert.equal(plain.area, null);
    assert.equal(plain.wheel.choices[0].label, "");
    assert.equal(plain.wheel.choices[1].enabled, false);
    assert.equal(plain.wheel.bestOf, "3");
    console.log(
      "PASS explicit save, blanks, disabled choices, rounds and privacy defaults",
    );
    const y = await editor(b);
    await y.field("id").selectOption(id);
    await y.click("view");
    await y.f.locator("[data-draft-apply]").click();
    assert.equal(await y.q.inputValue(), name);
    await y.f.locator("[data-draft-back]").click();
    assert.notEqual(await y.q.inputValue(), name);
    await y.click("view");
    await y.f.locator("[data-draft-apply]").click();
    assert.equal(await y.q.inputValue(), name);
    console.log("PASS second browser reopen, preview, replace and undo");
    await x.q.fill(name + " revised");
    await x.field("prefs").check();
    await x.field("area").check();
    await x.click("update");
    await x.click("yes");
    await x.wait("Copy saved");
    const changed = await fetchCopy(id);
    assert.equal(changed.area, "Exampleville");
    assert(changed.preferences);
    assert(
      !(await x.field("prefs").isChecked()) &&
        !(await x.field("area").isChecked()),
    );
    await y.click("update");
    await y.click("yes");
    await y.wait("changed or was removed");
    await y.click("remove");
    await y.click("yes");
    await y.wait("changed or was removed");
    assert.deepEqual(await fetchCopy(id), changed);
    console.log("PASS opt-in settings, stale update and stale removal refused");
    await y.click("add");
    await y.wait("Copy saved");
    const second = await y.field("id").inputValue();
    assert(second && second !== id && !before.some((row) => row.id === second));
    created.add(second);
    await y.field("id").scrollIntoViewIfNeeded();
    assert(
      await y
        .field("id")
        .evaluate((x) => x.getBoundingClientRect().right <= innerWidth),
    );
    if (!before.length)
      await y.page.screenshot({
        path: root + "/" + target + "-copies.jpg",
        quality: 90,
      });
    await y.click("remove");
    await y.click("no");
    assert.equal((await call("openWheel", { id: second })).status, 200);
    await y.click("remove");
    await y.click("yes");
    await y.wait("Copy removed");
    assert.equal(await y.q.inputValue(), name);
    assert.equal((await call("openWheel", { id: second })).status, 404);
    created.delete(second);
    await x.click("remove");
    await x.click("yes");
    await x.wait("Copy removed");
    created.delete(id);
    assert.deepEqual((await call("myWheels", {})).items, before);
    console.log(
      "PASS duplicate, cancel, delete, open draft retained and original list restored",
    );
  } finally {
    for (const id of created) {
      try {
        const r = await call("openWheel", { id });
        if (r.status === 200)
          await call("removeWheel", { id, revision: r.revision });
      } catch {}
    }
    await a.close();
    await b.close();
  }
})();
