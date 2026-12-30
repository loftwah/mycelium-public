const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  { chromium, webkit } = require("playwright");
const [spin, share] = process.argv.slice(2);
const release = (dir) => JSON.parse(fs.readFileSync(dir + "/local.log")).active;
const rows = require("../catalogue/previews.json");
const mode = process.argv[4];
const ids =
  mode === "largest"
    ? [...rows]
        .sort((a, b) => b.size - a.size)
        .slice(0, 4)
        .map((x) => x.id)
    : mode === "mixed"
      ? [
          "composer-spin-arcade-fast-food",
          "woodhouse-art-1326",
          "composer-media-studio",
          "share-edition-liferaft-recover-one-sticker",
        ].slice(0, Number(process.argv[5] || 4))
      : ["fast-food", "sunbury", "torquay", "essendon"].map(
          (x) => "composer-spin-arcade-" + x,
        );
const run = async () => {
  const left = await chromium.launch(),
    right = await webkit.launch();
  try {
    const { f: s, page: sp } = await require(process.env.SHARE_HOST).open(
      left,
      release(share + "/share"),
    );
    const { f: r, page: rp } = await require(process.env.SPIN_HOST).open(
      {
        newPage: () =>
          right.newPage({
            viewport: { width: 390, height: 844 },
            hasTouch: true,
            reducedMotion: "reduce",
          }),
      },
      release(spin + "/spin"),
    );
    for (const p of [sp, rp]) {
      assert.equal(new URL(p.url()).hostname, "127.0.0.1");
      p.setDefaultTimeout(9000);
    }
    await s.waitForSelector("#keep-view:enabled", { state: "attached" });
    await s.click("#see-archive");
    await s.selectOption("#scope", "files");
    for (const id of ids) {
      const search = s.locator(".gallery-controls [name=art]");
      await search.fill(id);
      await search.press("Enter");
      await s.click("#artwork-" + id + " .save-pick");
    }
    await s.click("#open-board");
    await s.locator("#board-list [data-down]").first().click();
    const order = [ids[1], ids[0], ...ids.slice(2)];
    const expected = await s.inputValue("#board-url");
    assert.deepEqual(
      new URL(expected).searchParams.get("board").split(","),
      order,
    );
    console.log("PASS Share order");
    const tap = (sel) => r.locator(sel).first().tap();
    for (const mode of ["wheel", "slots"]) {
      const [dl] = await Promise.all([
        sp.waitForEvent("download"),
        s.click("#board-" + mode),
      ]);
      const buffer = fs.readFileSync(await dl.path());
      assert.deepEqual(
        JSON.parse(buffer).records.map((x) => x.id),
        order,
      );
      const board = JSON.parse(buffer);
      if (board.pictures) {
        assert.equal(board.format, "maestro.artwork-board/2");
        const bad = structuredClone(board);
        const slot = bad.pictures.findIndex(Boolean);
        bad.pictures[slot] =
          (bad.pictures[slot][0] === "A" ? "B" : "A") +
          bad.pictures[slot].slice(1);
        await r
          .locator("#board-file")
          .setInputFiles({
            name: "changed.json",
            mimeType: "application/json",
            buffer: Buffer.from(JSON.stringify(bad)),
          });
        await r.getByText(/Board unavailable/).waitFor();
        assert.equal(await r.locator("#board-review").isVisible(), false);
        console.log("PASS rejected altered bytes", buffer.length);
      }
      await r.locator("#board-file").setInputFiles({
        name: "picks.json",
        mimeType: "application/json",
        buffer,
      });
      await tap("#board-apply");
      const nav = r.locator("nav[data-board-choices]");
      await nav.waitFor();
      assert.equal(
        await nav.locator("a").first().getAttribute("href"),
        expected,
      );
      assert.deepEqual(
        await nav
          .locator("[data-board-piece]")
          .evaluateAll((links) => links.map((l) => l.href.split("/").pop())),
        order,
      );
      assert.equal(await nav.locator("img").count(), ids.length);
      await nav
        .locator("img")
        .evaluateAll((imgs) => Promise.all(imgs.map((img) => img.decode())));
      assert(
        await nav.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth + 1 &&
            el.getBoundingClientRect().right <= window.innerWidth + 1,
        ),
      );
      for (const [i, id] of order.entries()) {
        const row = rows.find((x) => x.id === id);
        if (!row) continue;
        const src = await nav.locator("img").nth(i).getAttribute("src");
        const match = src.match(/^data:image\/(?:jpeg|png|webp);base64,(.+)$/);
        assert(match, "Missing image for " + id);
        assert.equal(
          require("crypto")
            .createHash("sha256")
            .update(Buffer.from(match[1], "base64"))
            .digest("hex"),
          row.sha,
        );
      }
      await tap("[data-spin-now]");
      await r.waitForSelector("#board-winner:visible");
      const winner = await r.getAttribute("#board-winner", "data-artwork-id");
      const url = "https://composer.loftwah.com/share/artwork/" + winner;
      assert.equal(
        await nav.locator("[aria-current]").getAttribute("href"),
        url,
      );
      assert.equal(
        await nav.locator("[data-picked-piece]").getAttribute("href"),
        url,
      );
      if (process.env.CHECK_PUBLIC === "1") {
        const compare = mode === "wheel";
        const expect = compare ? expected : url;
        assert.equal(new URL(expect).origin, "https://composer.loftwah.com");
        const [opened] = await Promise.all([
          rp.context().waitForEvent("page", { timeout: 10000 }),
          (compare
            ? nav.locator("a").first()
            : nav.locator("[data-picked-piece]")
          ).tap(),
        ]);
        await opened.waitForURL(expect, {
          waitUntil: "domcontentloaded",
          timeout: 18000,
        });
        assert.equal(await opened.evaluate(() => window.opener === null), true);
        if (compare) {
          const list = await opened
            .locator("[data-shared-board]")
            .first()
            .getAttribute("data-shared-board", { timeout: 8000 });
          assert.deepEqual(
            JSON.parse(list).map((x) => x.id),
            order,
          );
        } else {
          assert.equal(
            await opened.locator("h1").first().innerText({ timeout: 8000 }),
            await r.locator("#board-winner h2").innerText(),
          );
        }
        await opened.close();
        console.log("PASS public return", mode);
      }
      console.log(
        "PASS",
        mode,
        ids.length,
        "ordered previews and winning artwork",
        winner,
      );
    }
  } finally {
    await left.close();
    await right.close();
  }
};
run().catch((e) => {
  console.error(e.stack.slice(0, 650));
  process.exitCode = 1;
});
