// Local isolated owner only. The dashboard case uses the real app navigation bridge.
const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const rid = JSON.parse(fs.readFileSync(process.argv[2])).releaseId;
const dashboard = process.argv[3] === "dashboard";
async function run(engine) {
  const b = await engine.launch();
  try {
    const { page, f: direct } = await require(
      dashboard ? process.env.SHELL_HOST : process.env.SPIN_HOST,
    ).open(b, rid);
    const currentDesktop =
      dashboard && new URL(page.url()).origin === "http://127.0.0.1:19633";
    if (!currentDesktop)
      assert.equal(new URL(page.url()).origin, "http://127.0.0.1:19625");
    const action = currentDesktop && engine === webkit ? "tap" : "click";
    page.setDefaultTimeout(10500);
    const ids = ["cloudflare-cost-audit-cover", "bogan-hustler-game-cover"];
    let sent;
    if (dashboard) {
      ids.splice(1, 0, "woodhouse-art-1326");
      await page.waitForTimeout(1100);
      await page
        .getByRole("button", { name: "Maestro Share", exact: true })
        .first()
        [action]();
      const share = page
        .frameLocator('iframe[src*="/ui/maestro-share/"]')
        .first();
      await share.locator("#see-archive").press("Enter");
      await share.locator("#scope").selectOption("files");
      for (const id of ids) {
        const search = share.locator(".gallery-controls [name=art]");
        await search.fill(id);
        await search.press("Enter");
        await share.locator("#artwork-" + id + " [data-pin]")[action]();
      }
      await share.locator(".open-board")[action]();
      sent = await share.locator("#board-url").inputValue();
      assert.deepEqual(new URL(sent).searchParams.get("board").split(","), ids);
      await page.keyboard.press("Escape");
      if (currentDesktop)
        await page
          .getByRole("button", { name: "Apps", exact: true })
          .first()
          [action]();
      await page
        .getByRole("button", { name: "Spin", exact: true })
        .first()
        [action]();
      await page
        .locator('iframe[src*="/ui/maestro-spin/' + rid + '/"]')
        .first()
        .waitFor();
    } else if (engine === webkit)
      await page.setViewportSize({ width: 390, height: 850 });
    const f =
      direct ||
      page
        .frames()
        .find((x) => x.url().includes("/ui/maestro-spin/" + rid + "/"));
    await f.waitForFunction(
      () => typeof window.withBoardPictures === "function",
    );

    const board = await f.evaluate(
      (ids) => window.makeMaestroBoard(ids, true),
      ids,
    );
    const url = new URL(board.spinUrl);
    url.searchParams.set("play", "quick");
    url.searchParams.set("theme", "reef");
    const l = (k) => f.locator("[data-" + k + "]");
    const read = () =>
      l("control=label").evaluateAll((els) => els.map((e) => e.value));
    await l("control=label").first().waitFor({ state: "attached" });
    const before = await read();
    await l("edit-choices")[action]();
    await f.locator(".unfinished-wheel summary").first()[action]();
    const enter = async (link) => {
      await l("invite-url").fill(link);
      await l("invite-check")[action]();
    };
    const bad = new URL(url);
    bad.searchParams.set("board", ids.slice().reverse().join(","));
    for (const invalid of [
      bad.href,
      url.href.replace(ids[0], "missing-artwork"),
      url.href.replace(ids[0], ids[1]),
    ]) {
      await enter(invalid);
      assert(!(await l("draft-review").isVisible()));
      assert.deepEqual(await read(), before);
    }
    const review = async (link) => {
      await enter(link);
      await l("draft-apply").waitFor();
      const rows = l("draft-review").locator("li");
      assert.equal(await rows.count(), ids.length);
      for (const [i, p] of board.pieces.entries()) {
        const row = rows.nth(i),
          info = await row.innerText();
        assert(
          info.includes(p.title) &&
            info.includes(p.id) &&
            info.includes(p.credit),
        );
        assert(await row.locator("img").evaluate((e) => e.naturalWidth > 0));
      }
    };
    if (!dashboard) {
      const remote = await f.evaluate(
        () =>
          window.makeMaestroBoard([
            "cloudflare-cost-audit-cover",
            "woodhouse-art-1326",
          ]).spinUrl,
      );
      await enter(remote);
      await l("draft-note")
        .filter({ hasText: /permission|could not check|couldn’t verify the preview/i })
        .waitFor();
      assert(!(await l("draft-review").isVisible()));
      await f.evaluate(() => {
        const original = window.withBoardPictures;
        window.withBoardPictures = (x) =>
          new Promise((resolve) => {
            window.release = () => resolve(original(x));
            window.withBoardPictures = original;
          });
      });
      await enter(url.href);
      await l("invite-url").fill("changed");
      await f.evaluate(() => window.release());
      await page.waitForTimeout(200);
      assert(!(await l("draft-review").isVisible()));
    }
    await review(sent || board.url);
    await l("draft-apply")[action]();
    assert.deepEqual(await read(), board.entries);
    await l("draft-back")[action]();
    assert.deepEqual(await read(), before);
    assert.equal(await l("board-piece").count(), 0);
    await review(url.href);
    await l("draft-apply")[action]();
    await l("editor-done")[action]();
    assert.equal(await l("spin").getAttribute("data-display"), "slots");
    assert.equal(await l("spin").getAttribute("data-skin"), "reef");
    assert.equal(await l("game-skip").getAttribute("aria-pressed"), "true");
    assert.deepEqual(
      await l("board-piece").evaluateAll((es) =>
        es.map((e) => e.href.split("/").pop()),
      ),
      ids,
    );
    await l("share")[action]();
    await f.waitForSelector("[data-share-dialog][open]");
    const outgoing = new URL(await l("share-url").inputValue());
    for (const key of ["display", "theme", "play", "board"])
      assert.equal(
        outgoing.searchParams.get(key),
        url.searchParams.get(key),
        key,
      );
    const template = JSON.parse(
      new URLSearchParams(outgoing.hash.slice(1)).get("wheel"),
    );
    assert.deepEqual(template.entries, board.entries);
    await page.keyboard.press("Escape");
    await l("share-dialog").waitFor({ state: "hidden" });
    await l("spin-now")[action]();
    const winner = f.locator("#board-winner");
    await winner.waitFor();
    const id = await winner.getAttribute("data-artwork-id"),
      index = ids.indexOf(id);
    assert(index >= 0);
    assert.equal((await l("result").innerText()).trim(), board.entries[index]);
    assert.equal(
      await l("picked-piece").getAttribute("href"),
      "https://composer.loftwah.com/share/artwork/" + id,
    );
    if (dashboard) {
      await winner.locator("[data-share-return=artwork]")[action]();
      const s = page.frameLocator('iframe[src*="/ui/maestro-share/"]').first();
      const detail = s.getByRole("dialog", {
        name: "Artwork review",
        exact: true,
      });
      await detail.waitFor();
      assert((await detail.innerText()).includes(board.pieces[index].title));
      assert((await detail.textContent()).includes(id));
      await detail.locator("#review img[src]:visible").first().waitFor();
      await detail
        .locator("#review img[src]:visible")
        .first()
        .evaluate((img) => img.decode());
      await detail.locator("header button").first()[action]();
      assert.deepEqual(
        await s
          .locator("#board-list li[data-piece]")
          .evaluateAll((rows) => rows.map((row) => row.dataset.piece)),
        ids,
      );
    }
    console.log(
      "PASS",
      engine.name(),
      action,
      rid,
      dashboard ? "dashboard return" : "local and denied",
      "board order, preview, undo, slots, winner",
      id,
    );
  } finally {
    await b.close();
  }
}
run(chromium)
  .then(() => run(webkit))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
