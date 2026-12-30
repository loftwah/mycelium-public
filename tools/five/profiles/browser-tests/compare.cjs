// Use only on a disposable, empty member account on the loopback test host.
const assert = require("node:assert/strict");
const { chromium, webkit } = require("playwright");
const { open } = require(process.env.LINKAROOIE_HOST);
const rid = JSON.parse(
  require("node:fs").readFileSync(process.argv[2]),
).releaseId;
async function run(engine) {
  const browser = await engine.launch();
  try {
    const first = await open(browser, rid);
    assert.equal(new URL(first.page.url()).hostname, "127.0.0.1");
    const read = () => first.call("loadProfile", {});
    const initial = await read();
    assert(initial.status === 200 && !initial.profile && !initial.shownHandle);
    const handle = "comparet" + Date.now();
    const profile = await first.f.evaluate(() => window.linkarooie.blank());
    profile.config.handle = handle;
    profile.cards = ["Garden", "Concert"].map((title) => ({
      id: crypto.randomUUID(),
      title,
      status: "draft",
      url: "https://example.org/" + title,
      description: "",
      icon: "link",
      pinned: false,
      group: "",
    }));
    const saved = await first.call("saveProfile", {
      profile,
      version: initial.version,
    });
    assert.equal(saved.status, 200);
    let version = saved.version;
    try {
      const second = await open(browser, rid);
      for (const { f, page } of [first, second]) {
        page.setDefaultTimeout(7500);
        if (engine === webkit)
          await page.setViewportSize({ width: 390, height: 844 });
        await f.click("#lk-studio");
        await f.waitForSelector("#lk-title");
        await f.click("#lk-tab-cards");
      }
      const a = first.f,
        b = second.f;
      const card = (f, id) => f.locator('[data-item-id="' + id + '"]');
      const row = profile.cards[0].id;
      const edit = async (f, title) => {
        await card(f, row).locator("[data-action=edit]").click();
        await f.fill("#lk-item-title", title);
      };
      const submit = async (f) => {
        await f.click("#lk-save");
        await f.waitForSelector("#lk-save:not([inert] *)");
      };
      const commit = async (f) => {
        await submit(f);
        await f.waitForFunction(
          () => document.querySelector("#lk-changed").textContent === "Saved",
        );
        version++;
      };
      await edit(a, "Garden saved");
      await a.selectOption("#lk-item-status", "hidden");
      await a.click("#lk-apply-item");
      await card(a, row).locator("[data-action=down]").click();
      await commit(a);
      await edit(b, "Garden local");
      await b.fill("#lk-item-description", "Local notes");
      await b.click("#lk-apply-item");
      await submit(b);
      await b.waitForSelector("#lk-compare");
      assert(await b.isDisabled("#lk-save"));
      const compare = async () => {
        await b.click("#lk-compare");
        await b.waitForSelector("#lk-apply-comparison");
        assert(await b.isDisabled("#lk-apply-comparison"));
        const d = b.locator(".lk-editor dialog[open]");
        assert(await d.evaluate((x) => x.scrollWidth <= x.clientWidth + 1));
        const t = await d.innerText();
        for (const text of [
          "https://example.org/Garden",
          "Local notes",
          "Garden saved",
          "Garden local",
          "hidden",
          "Concert",
        ])
          assert(t.includes(text), text);
      };
      await compare();
      await b.click("#lk-cancel");
      assert.equal(
        await card(b, row).locator("h3").innerText(),
        "Garden local",
      );
      await compare();
      await b.locator(".lk-comparison input[value=mine]").check();
      await b.click("#lk-apply-comparison");
      assert.equal((await read()).version, version);
      assert.equal(
        await card(b, row).locator("h3").innerText(),
        "Garden local",
      );
      assert.equal(
        await b.locator("[data-item-id] h3").first().innerText(),
        "Concert",
      );
      console.log(
        "PASS compare, cancel, preserve local edits, saved visibility and order",
        engine.name(),
      );
      await a.click("#lk-tab-config");
      await a.fill("#lk-intro", "Third edit");
      await commit(a);
      await submit(b);
      await b.waitForSelector("#lk-compare");
      await b.click("#lk-compare");
      await b.waitForSelector("#lk-apply-comparison");
      assert.match(await b.innerText(".lk-editor dialog[open]"), /Third edit/);
      await b.click("#lk-apply-comparison");
      await commit(b);
      const result = await read();
      assert.equal(result.version, version);
      assert(!result.shownHandle);
      assert.equal(result.profile.config.intro, "Third edit");
      assert.deepEqual(result.profile.cards, [
        profile.cards[1],
        {
          ...profile.cards[0],
          title: "Garden local",
          description: "Local notes",
          status: "hidden",
        },
      ]);
      console.log(
        "PASS second stale save, unrelated field merged, no reader publication",
        engine.name(),
      );
      await b.click("#lk-tab-config");
      await b.fill("#lk-intro", "After lost reply");
      await b.evaluate(() => {
        const call = window.profileMethod;
        window.profileMethod = async (method, params) => {
          const result = await call(method, params);
          if (method === "saveProfile" && result.status === 200) {
            window.profileMethod = call;
            throw Error("Simulated lost reply after commit");
          }
          return result;
        };
      });
      await submit(b);
      await b.waitForSelector("#lk-compare");
      const afterLoss = await read();
      assert.equal(afterLoss.version, version + 1);
      version++;
      await b.click("#lk-compare");
      await b.click("#lk-apply-comparison");
      assert.equal(await b.inputValue("#lk-intro"), "After lost reply");
      assert(await b.isDisabled("#lk-save"));
      assert.equal((await read()).version, version);
      console.log(
        "PASS lost response reconciled without repeating save",
        engine.name(),
      );
    } finally {
      const state = await read();
      if (
        state.profile?.config.handle === handle &&
        !state.shownHandle &&
        state.version === version
      ) {
        assert.equal(
          (await first.call("clearProfile", { version })).status,
          200,
        );
        assert.equal((await read()).profile, null);
        console.log("PASS cleared test draft");
      } else throw Error("Unexpected fixture state");
    }
  } finally {
    await browser.close();
  }
}
run(chromium)
  .then(() => run(webkit))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
