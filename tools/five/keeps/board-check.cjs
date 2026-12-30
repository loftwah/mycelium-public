const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("fs");
const [dir, where, mode] = process.argv.slice(2);
const local = where === "local",
  rid = JSON.parse(fs.readFileSync(dir + "/spin/local.log")).active;
const open = (b) => require(process.env.SPIN_HOST).open(b, rid);
const file = process.env.ARTWORK_BOARD,
  board = JSON.parse(fs.readFileSync(file));
const tag = dir + "/" + where + "-" + mode;
let step = "open",
  p;
(async () => {
  const a = await chromium.launch(),
    b = await webkit.launch();
  try {
    const x = await open(a);
    p = x.page;
    const f = x.f;
    p.setDefaultTimeout(13000);
    const initial = await x.call("keptDraws", {});
    assert.equal(initial.status, 200);
    assert.deepEqual(initial.items, []);
    assert.equal(await f.locator("#keep-draw").isVisible(), false);
    step = "open series";
    await f.setInputFiles("#board-file", file);
    await f.waitForSelector("#board-review[open]");
    await f.selectOption("#board-rounds", "3");
    await f.click("#board-apply");
    await f.getByText(/Board loaded/).waitFor();
    await f.check("#save-member");
    await f.click("[data-spin-now]");
    await f.waitForSelector("#keep-board:enabled");
    const id = await f.inputValue("#draw-id"),
      commitment = await f.textContent("[data-commitment]");
    assert(id && commitment);

    assert.deepEqual((await x.call("keptDraws", {})).items, []);
    console.log("PASS explicit only, one turn, no automatic bookmark");
    step = "keep";
    await f.click("#keep-draw");
    await f.getByText(/Kept in this Oyster/).waitFor();
    assert.equal((await x.call("keptDraws", {})).items[0].board, undefined);
    await p.screenshot({ path: tag + "-choices.jpg" });
    for (let i = 0; i < 2; i++) {
      await f.click("#keep-board");
      await f.getByText(/Draw and Share references kept/).waitFor();
      await f.waitForSelector("#keep-board:enabled");
    }
    const rows = (await x.call("keptDraws", {})).items;
    assert.equal(rows.length, 1);
    assert.deepEqual(JSON.parse(rows[0].board), board);
    assert.equal(rows[0].count, 1);
    assert.equal(rows[0].id, id);
    console.log("PASS keep twice, one link");
    await p.context().close();
    step = "resume on mobile";
    const y = await open(b);
    p = y.page;
    await p.setViewportSize({ width: 390, height: 844 });
    p.setDefaultTimeout(16000);
    const g = y.f;
    const browse = async () => {
      await g.click("#browse-draws");
      await g.waitForSelector("#draw-list li button:enabled");
      assert(
        await g
          .locator("#draw-list")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
    };
    await browse();
    const card = g.locator("#draw-list li button").first();
    assert((await card.innerText()).includes("In progress"));
    assert(
      await card.evaluate(
        (button) =>
          getComputedStyle(button).display === "block" &&
          button.clientWidth >= 210 &&
          button.scrollWidth <= button.clientWidth,
      ),
    );
    await p.screenshot({ path: tag + "-progress.jpg" });
    await card.click();
    await g.waitForSelector("[data-auto]:enabled");
    assert.equal(await g.textContent("[data-commitment]"), commitment);
    assert.equal(await g.inputValue("#draw-id"), id);
    assert.equal(await g.getAttribute("[data-spin]", "data-display"), mode);
    console.log("PASS same account WebKit, exact commitment and display");
    step = "finish";
    if (process.env.CHECK_BOARD_PICTURES === "1") {
      const thumbs = require("../catalogue/previews.json");
      const images = g.locator("nav[data-board-choices] img");
      assert.equal(await images.count(), board.records.length);
      for (const [i, { id }] of board.records.entries()) {
        const image = images.nth(i);
        await image.evaluate((img) => img.decode());
        const row = thumbs.find((x) => x.id === id);
        if (row)
          assert.equal(
            require("crypto")
              .createHash("sha256")
              .update(
                Buffer.from(
                  (await image.getAttribute("src")).split(",")[1],
                  "base64",
                ),
              )
              .digest("hex"),
            row.sha,
          );
      }
      console.log("PASS bookmark restored exact thumbnail bytes through Share");
    }
    assert.match(
      await g.innerText("#board-status"),
      /Share (board restored|references active)/,
    );
    await g.click("[data-auto]");
    await g.waitForSelector("#local-save:enabled");
    const [dl] = await Promise.all([
      p.waitForEvent("download"),
      g.click("#local-save"),
    ]);
    const receipt = JSON.parse(fs.readFileSync(await dl.path()));
    const { verifySpin } =
      await import("../spin/upstream/src/lib/spin-protocol.mjs");
    assert(await verifySpin(receipt));
    assert.equal(receipt.commitment, commitment);
    const row = board.records[receipt.winner];
    assert.equal(
      await g.getAttribute("#board-winner", "data-artwork-id"),
      row.id,
    );
    assert(!JSON.stringify(receipt).includes(row.id));
    await g.click("#board-winner summary");
    assert((await g.innerText("#board-winner")).includes(row.revision));
    await p.screenshot({ path: tag + "-credit.jpg" });
    await browse();
    const text = await card.innerText();
    assert(text.includes(receipt.config.entries[receipt.winner]));
    await p.screenshot({ path: tag + "-result.jpg" });
    await card.click();
    await g.getByText("Opened the saved draw.").waitFor();
    assert.equal(await g.textContent("[data-commitment]"), commitment);
    assert.equal(
      await g.getAttribute("#board-winner", "data-artwork-id"),
      row.id,
    );
    console.log("PASS result, live winner in list, verified exported draw");
    step = "forget";
    await browse();
    const saved = await y.call("keptDraws", {});
    assert.deepEqual(
      saved.items.map((item) => item.id),
      [id],
    );
    await g
      .getByRole("button", {
        name: "Forget " + saved.items[0].question + " " + id.slice(0, 8),
        exact: true,
      })
      .click();
    await g.getByText(/No kept draws/).waitFor();
    assert.deepEqual((await y.call("keptDraws", {})).items, []);
    assert.equal(
      JSON.parse((await y.call("currentSeries", { id })).record).commitment,
      commitment,
    );
    console.log("PASS forgot link, original ID still works");
    await g.locator("#draw-list header button").click();
    await g.click("#lookup-member");
    await g.fill("#member-id", id);
    await g.click("#resume-member");
    await g.waitForSelector("#lookup-fields", { state: "hidden" });
    await g.waitForSelector("#board-winner", { state: "hidden" });
    assert.equal(
      await g.getAttribute("#board-winner", "data-artwork-id"),
      null,
    );
    assert.equal(await g.textContent("[data-commitment]"), commitment);
    console.log(
      "PASS ID alone has no credit after restoring the very same labels",
    );
  } catch (e) {
    if (p && !p.isClosed()) await p.screenshot({ path: tag + "-fail.jpg" });
    throw e;
  } finally {
    await a.close();
    await b.close();
  }
})().catch((e) => {
  console.log("FAIL", step, e.message.slice(0, 235));
  process.exitCode = 1;
});
