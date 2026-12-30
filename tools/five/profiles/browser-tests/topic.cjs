// Only on an empty, disposable loopback Oyster. Writes and removes fictional data.
const assert = require("node:assert/strict"),
  fs = require("node:fs");
const { chromium, webkit } = require("playwright");
const { open } = require(process.env.LINKAROOIE_HOST);
const rid = JSON.parse(fs.readFileSync(process.argv[2])).releaseId;
async function run(engine) {
  const browser = await engine.launch();
  try {
    const { page, f, call } = await open(browser, rid);
    assert.equal(new URL(page.url()).hostname, "127.0.0.1");
    const before = await call("loadProfile", {});
    assert(before.status === 200 && !before.profile && !before.shownHandle);
    const handle = "piece" + Date.now();
    const profile = await f.evaluate(() => window.linkarooie.blank());
    profile.config.handle = handle;
    profile.cards = ["Garden", "Garden", "Concert", "Private", "Hidden"].map(
      (title, i) => ({
        id: crypto.randomUUID(),
        title,
        status: i === 3 ? "draft" : i === 4 ? "hidden" : "published",
        url: "https://example.org/" + i,
        description: "",
        icon: "link",
        pinned: i === 0,
        group: "Music",
      }),
    );
    const saved = await call("saveProfile", {
      profile,
      version: before.version,
    });
    assert.equal(saved.status, 200);
    let show;
    try {
      show = await call("showProfile", { version: saved.version });
      assert.equal(show.status, 200);
      await page.setViewportSize({
        width: engine === webkit ? 390 : 1240,
        height: 850,
      });
      const q = (s) => f.locator(s);
      const press = (name) =>
        f.getByRole("button", { name, exact: true }).click();
      await q("#lk-find input").fill(handle);
      await q("#lk-find button").click();
      await q(".lkr-piece summary").click();
      assert.deepEqual(await q(".lkr-piece option").allTextContents(), [
        "Garden",
        "Concert",
      ]);
      const note = q(".lkr-piece textarea"),
        save = q(".lkr-piece button").first();
      await note.fill("x".repeat(152));
      assert(await save.isDisabled());
      await note.fill("x".repeat(151));
      assert(await save.isEnabled());
      await q("#lk-refresh").isDisabled().then(assert);
      await q(".lk-window .lk-bar button").last().click();
      await press("Keep editing");
      await q(".lkr-piece select").selectOption("Concert");
      await note.fill("Great evening");
      const download = async (loc) => {
        const [file] = await Promise.all([
          page.waitForEvent("download"),
          loc.click(),
        ]);
        assert.equal(file.suggestedFilename(), "mara-postcard.json");
        return JSON.parse(fs.readFileSync(await file.path()));
      };
      const first = await download(save);
      assert.deepEqual(first, {
        format: "mara.postcard",
        version: 1,
        message: "Concert — Great evening",
        alias: "",
        photo: null,
        fill: false,
        position: 50,
      });
      await q("#lk-refresh:enabled").waitFor();
      const close = async () => {
        await q("dialog:has(.lk-guest) .lk-bar button").last().click();
        await q(".lk-guest").waitFor({ state: "detached" });
      };
      await press("Leave a postcard");
      await press("Accept postcards");
      await q("#postcard-message").waitFor();
      const load = async (draft) => {
        await q("#draft-options summary").click();
        await q("#open-draft").setInputFiles({
          name: "mara-postcard.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(draft)),
        });
      };
      await load(first);
      await q("#draft-status").filter({ hasText: "Draft opened" }).waitFor();
      assert.equal(await q("#postcard-message").inputValue(), first.message);
      await q("#guest-postcard input[name=author]").fill("Rae");
      const png = await f.evaluate(() => {
        const c = document.createElement("canvas");
        c.width = 240;
        c.height = 120;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#304880";
        ctx.fillRect(0, 0, 240, 120);
        return c.toDataURL().split(",")[1];
      });
      await q("#photo-file").setInputFiles({
        name: "sky.png",
        mimeType: "image/png",
        buffer: Buffer.from(png, "base64"),
      });
      await q("#photo-status").filter({ hasText: "Photo added" }).waitFor();
      await q("#photo-fill").check();
      await q("#photo-position").press("End");
      await q("#guest-postcard input[name=consent]").check();
      const full = await download(q("#save-draft"));
      assert.equal(full.alias, "Rae");
      assert(
        full.fill &&
          full.position === 100 &&
          full.photo.startsWith("data:image/png;base64,") &&
          !("consent" in full),
      );
      await close();
      await press("Add a photo in the guestbook");
      await load({ ...full, position: 101 });
      await q("#draft-status").filter({ hasText: "Couldn’t open" }).waitFor();
      await q("#draft-options summary").click();
      const back = process.env.ORIGINAL_GUESTBOOK
        ? await require("./original-guestbook.cjs")(browser, full)
        : full;
      await load(back);
      await q("#draft-status").filter({ hasText: "Draft opened" }).waitFor();
      assert.equal(
        await q("#photo-position").inputValue(),
        String(back.position),
      );
      assert.equal(await q("#postcard-message").inputValue(), back.message);
      if (back !== full)
        console.log(
          engine.name(),
          "PASS original Guestbook opened photo and returned changed text and crop",
        );
      assert.equal(
        await q("#guest-postcard input[name=consent]").isChecked(),
        false,
      );
      await q("#draft-options summary").click();
      await load(first);
      await q("#draft-status").filter({ hasText: "still here" }).waitFor();
      assert.equal(
        await q("#guest-postcard input[name=author]").inputValue(),
        "Rae",
      );
      await close();
      await press("See approved postcards");
      await q(".lk-guest")
        .getByText("No approved postcards to show yet.")
        .waitFor();
      assert.equal(await q("#guest-postcard").count(), 0);
      await press("Review postcards");
      await q(".lk-guest").getByText("No postcards to review.").waitFor();
      await press("Pause submissions");
      await close();
      await press("Leave a postcard");
      await q(".lk-guest")
        .getByText("Postcard submissions are paused.")
        .waitFor();
      assert.equal(await q("#guest-postcard").count(), 0);
      console.log(
        engine.name(),
        "PASS shown profile, topics, limit, cancellation, original JSON download, photo crop round trip, consent reset, protected edits, separate reading, no submission and pause",
      );
    } finally {
      const own = await call("loadProfile", {});
      assert.equal(own.profile?.config.handle, handle);
      assert.equal(own.version, show?.version ?? saved.version);
      const hidden = own.shownHandle
        ? await call("hideProfile", { version: own.version })
        : own;
      assert.equal(
        (await call("clearProfile", { version: hidden.version })).status,
        200,
      );
    }
  } finally {
    await browser.close();
  }
}
(async () => {
  for (const engine of [chromium, webkit]) await run(engine);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
