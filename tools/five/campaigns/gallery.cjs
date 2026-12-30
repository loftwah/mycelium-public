const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("fs"),
  crypto = require("node:crypto");
const [r, where, only] = process.argv.slice(2),
  images = require("./images.json"),
  rid = JSON.parse(fs.readFileSync(r + "/share/local.log")).active;
const ids = Object.keys(images);
(async () => {
  for (const engine of [chromium, webkit]) {
    if (only && only !== engine.name()) continue;
    const b = await engine.launch(),
      dir = r + "/" + where + "-" + engine.name();
    fs.mkdirSync(dir, { recursive: true });
    let step = "open",
      p;
    try {
      const { page, f } = await require(process.env.SHARE_HOST).open(b, rid);
      p = page;
      p.setDefaultTimeout(9500);
      if (engine === webkit)
        await p.setViewportSize({ width: 390, height: 844 });
      const l = (s) => f.locator(s).first(),
        click = (s) => l(s).click();
      const save = async (selector, name) => {
        const [d] = await Promise.all([
          p.waitForEvent("download"),
          click(selector),
        ]);
        const file = dir + "/" + (name || d.suggestedFilename());
        await d.saveAs(file);
        await p.waitForTimeout(400);
        return [fs.readFileSync(file), d.suggestedFilename()];
      };
      await click("#see-archive");
      await l("#scope").selectOption("full");
      await f.waitForFunction(() =>
        document
          .querySelector(".gallery-results p")
          .textContent.includes("of 193"),
      );
      await l("#scope").selectOption("files");
      for (const id of ids) {
        step = id;
        await l("[name=art]").fill(id);
        const tile = "#artwork-" + id + " [data-artwork-open]";
        const source = images[id];
        await click(tile);
        const dl = l("#download-image");
        await l("#download-image:enabled").waitFor();
        assert.equal(await dl.innerText(), "Save image");
        assert.match(
          await l("#review").innerText(),
          /Original · SHA-256 matches/,
        );
        assert((await l("#review").textContent()).includes(source.revision));
        const img = l("#review img");
        await img.evaluate((i) => i.decode());
        assert.deepEqual(
          await img.evaluate((i) => [i.naturalWidth, i.naturalHeight]),
          [source.width, source.height],
        );
        if (id === "it-kept-working")
          await p.screenshot({ path: dir + "/gallery.jpg", quality: 90 });
        if (where === "local" && id === ids[0]) {
          let n = 0;
          const count = () => n++;
          p.on("download", count);
          const pattern = "**/campaign-originals/" + source.name;
          await p.route(pattern, (t) =>
            t.fulfill({ status: 200, body: Buffer.alloc(source.bytes) }),
          );
          await dl.click();
          await l(".proof output")
            .filter({ hasText: "Could not verify" })
            .waitFor();
          await p.unroute(pattern);
          assert.equal(n, 0);
          await click(".proof header button");
          await p.route(pattern, (t) => t.fulfill({ status: 404, body: "" }));
          await click(tile);
          await l("#review").filter({ hasText: "File check failed" }).waitFor();
          assert(await dl.isDisabled());
          assert.equal(n, 0);
          p.off("download", count);
          await p.unroute(pattern);
          await click(".proof header button");
          await click(tile);
          console.log(
            "PASS corrupt and missing original, no preview substitution",
            engine.name(),
          );
        }
        const [bytes, name] = await save("#download-image");
        assert.equal(name, source.name);
        assert.equal(
          crypto.createHash("sha256").update(bytes).digest("hex"),
          source.sha256,
        );
        await click("#add-pick");
        console.log("PASS", engine.name(), "archive image", id);
      }
      step = "shortlist";
      const [list] = await save("#save-list", "six.json");
      assert.deepEqual(
        JSON.parse(list).records.map((x) => x.id),
        ids,
      );
      await click("#open-board");
      for (const start of [0, 4]) {
        const picks = ids.slice(start, start + 4);
        await l("#board-link").fill(
          "https://composer.loftwah.com/share?board=" + picks.join("%2C"),
        );
        await click("#board-review");
        await click("#board-apply");
        await save("#sheet-save", "sheet-" + start + ".zip");
        const [board] = await save("#board-wheel", "board-" + start + ".json");
        assert.deepEqual(
          JSON.parse(board).records,
          JSON.parse(list).records.slice(start, start + 4),
        );
      }
      console.log(
        "PASS",
        engine.name(),
        "six picks, two contact sheets and two Spin boards",
      );
    } catch (e) {
      console.log("FAIL", step, e.message.slice(0, 470));
      if (p) await p.screenshot({ path: dir + "/fail.jpg" });
      process.exitCode = 1;
    } finally {
      await b.close();
    }
  }
})();
