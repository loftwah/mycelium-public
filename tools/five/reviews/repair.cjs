const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const [r, where] = process.argv.slice(2),
  rid = JSON.parse(fs.readFileSync(r + "/share/local.log")).active;
const ids = ["fast-food", "sunbury", "torquay", "essendon"].map(
  (x) => "composer-spin-arcade-" + x,
);
const missing = "fictional-retired-poster";
const original = {
  name: "Friday at the pier",
  note: "Keep the pier visible.",
  ids: [ids[0], missing, ids[2]],
  choice: missing,
};
const books = [
  original,
  { ...original, name: "Opening night", choice: ids[2] },
  { ...original, name: "Earlier season", ids: [missing] },
  { ...original, name: "Closing night", ids: [ids[3]], choice: "" },
];
const file = (boards) => ({
  name: "shortlists.json",
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify({ version: 1, boards })),
});
(async () => {
  const { parseShelf } = await import(
    process.env.APP_COMPOSER + "/src/lib/shortlist-library.ts"
  );
  for (const engine of [chromium, webkit]) {
    const b = await engine.launch();
    try {
      const { page, f, call } = await require(process.env.SHARE_HOST).open(
        b,
        rid,
      );
      const dir = r + "/" + where + "-" + engine.name();
      fs.mkdirSync(dir, { recursive: true });
      if (engine === webkit)
        await page.setViewportSize({ width: 390, height: 844 });
      const before = await call("loadReviews", {});
      assert.equal(before.status, 200);
      assert.deepEqual(before.boards, []);
      const l = (k) => f.locator("#" + k),
        click = (k) => l(k).click();
      await click("open-board");
      await f.click("#shortlists summary");
      await f.waitForFunction(() =>
        document
          .querySelector("#shortlists summary span")
          .textContent.includes("/ 24"),
      );
      const load = async () => {
        await l("review-file").setInputFiles(file(books));
        await l("review-repair").waitFor();
      };
      await load();
      const rows = l("review-repair").locator("article");
      assert.equal(await rows.count(), 4);
      assert((await rows.first().innerText()).includes(missing));
      assert.equal(await rows.nth(2).locator("button").count(), 0);
      assert.equal(await l("review-add").isVisible(), false);
      assert(
        await l("maestro-board").evaluate(
          (el) => el.scrollWidth <= el.clientWidth + 1,
        ),
      );
      await l("review-repair-title").scrollIntoViewIfNeeded();
      await page.screenshot({ path: dir + "/repair.jpg" });
      await click("review-dismiss");
      assert.equal(await l("review-repair").isVisible(), false);
      assert.deepEqual(await call("loadReviews", {}), before);
      console.log(
        "PASS",
        engine.name(),
        "missing IDs, all missing, cancellation and no partial import",
      );
      for (const i of [0, 1]) {
        await load();
        await rows.nth(i).locator("button").click();
        const choice = i ? ids[2] : "";
        assert.equal(await l("review-choice").inputValue(), choice);
        assert.equal(await l("review-name").inputValue(), books[i].name);
        assert.equal(await l("review-note").inputValue(), original.note);
        await page.screenshot({ path: dir + "/copy" + i + ".jpg" });
        const [d] = await Promise.all([
          page.waitForEvent("download", { timeout: 9000 }),
          click("review-one"),
        ]);
        await d.saveAs(dir + "/copy" + i + ".json");
        assert.deepEqual(
          parseShelf(fs.readFileSync(dir + "/copy" + i + ".json", "utf8")),
          [{ ...books[i], ids: [ids[0], ids[2]], choice }],
        );
      }
      console.log(
        "PASS",
        engine.name(),
        "original parser, preserved order and notes, removed and retained choices",
      );
      const [d] = await Promise.all([
        page.waitForEvent("download", { timeout: 9000 }),
        click("board-wheel"),
      ]);
      const board = JSON.parse(fs.readFileSync(await d.path()));
      assert.deepEqual(
        board.records.map((x) => x.id),
        [ids[0], ids[2]],
      );
      for (const value of [missing, original.note, books[1].name])
        assert(!JSON.stringify(board).includes(value));
      await l("review-file").setInputFiles(
        file([{ ...original, ids: [missing, missing] }]),
      );
      await f.waitForFunction(() =>
        document
          .querySelector("#review-status")
          .textContent.includes("Import stopped"),
      );
      assert(!(await l("review-repair").isVisible()));
      assert.equal(await l("review-choice").inputValue(), ids[2]);
      assert.deepEqual(await call("loadReviews", {}), before);
      console.log(
        "PASS",
        engine.name(),
        "Spin excludes private fields, malformed import stopped, account unchanged",
      );
      if (where === "local") {
        assert.equal(new URL(page.url()).hostname, "127.0.0.1");
        // Model a saved shelf from a previous archive without changing storage.
        await f.evaluate((books) => {
          const original = window.callShare;
          window.callShare = (method, input) =>
            method === "loadReviews"
              ? Promise.resolve({ status: 200, version: 5, boards: books })
              : original(method, input);
        }, books);
        await click("review-refresh");
        const saved = l("review-items").locator(":scope > div");
        await saved.nth(3).waitFor();
        assert.equal(await saved.nth(0).getByText("View my pick").count(), 0);
        assert.equal(await saved.nth(1).getByText("View my pick").count(), 1);
        assert.equal(await saved.nth(2).getByText(/Open/).count(), 0);
        await saved.first().getByText("Open 2 available").click();
        assert.equal(await l("review-choice").inputValue(), "");
        const [download] = await Promise.all([
          page.waitForEvent("download"),
          click("review-all"),
        ]);
        assert.deepEqual(
          parseShelf(fs.readFileSync(await download.path(), "utf8")),
          books,
        );
        console.log(
          "PASS",
          engine.name(),
          "simulated older account lists keep every original ID and note",
        );
      }
    } finally {
      await b.close();
    }
  }
})().catch((e) => {
  console.error(e.stack.slice(0, 470));
  process.exitCode = 1;
});
