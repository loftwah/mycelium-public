const { chromium, webkit } = require("playwright");
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const base = path.resolve(process.argv[2]);
process.env.ORIGINALS = path.resolve(process.argv[3]);
const root = path.join(process.env.ORIGINALS, "projects/share/bundle");
const { compile } = require(path.join(base, "share/build.cjs"));
const read = (f) => fs.readFileSync(f, "utf8");
async function main() {
  const { js, digest, data } = await compile(
    "production",
    path.join(base, "live/wall.js"),
  );
  const { bundle } = await import(path.join(base, "boards/tools.mjs"));
  const source =
    Buffer.from(bundle(data, digest)).toString() +
    ";" +
    js.replace(
      "\n connectWhenReady()\n",
      () =>
        '\n connectWhenReady()\n window.testPicks=values=>{selected.clear();for(const id of values)selected.add(id)};window.breakCredit=id=>items.get(id).credit="";\n' +
        read(path.join(__dirname, "share.js")) +
        "\n",
    );
  const origin = "http://127.0.0.1:19013";
  for (const engine of [chromium, webkit]) {
    const b = await engine.launch();
    try {
      const p = await b.newPage({
        viewport: { width: Number(process.env.WIDTH) || 360, height: 800 },
        serviceWorkers: "block",
        reducedMotion: "reduce",
      });
      p.setDefaultTimeout(4500);
      const errors = [];
      p.on("pageerror", (e) => {
        console.error(e.message);
        errors.push(e.name);
      });
      await p.route("**/*", (r) => {
        const u = new URL(r.request().url());
        if (u.origin !== origin) {
          errors.push(u.hostname);
          return r.abort();
        }
        if (u.protocol === "blob:") return r.continue();
        if (u.pathname === "/gallery.js")
          return r.fulfill({
            body: source,
            contentType: "application/javascript",
          });
        if (["/bridge.js", "/connect.js"].includes(u.pathname))
          return r.fulfill({
            body: 'window.saved=[];window.saveToHost=async(name,blob)=>window.saved.push([name,JSON.parse(await blob.text())]);Object.defineProperty(navigator,"clipboard",{value:{writeText:v=>window.clip=v}})',
            contentType: "application/javascript",
          });
        const f = path.resolve(
          root,
          "." + (u.pathname === "/" ? "/index.html" : u.pathname),
        );
        if (!f.startsWith(root + "/") || !fs.existsSync(f))
          return r.fulfill({ status: 404 });
        return r.fulfill({ path: f });
      });
      const click = (s) => p.locator(s).first().click();
      const visible = (s) => p.locator(s).first().waitFor({ state: "visible" });
      const order = () =>
        p
          .locator("#board-list li")
          .evaluateAll((els) => els.map((x) => x.dataset.piece));
      await p.goto(origin);
      await visible("#open-board");
      const ids = await p
        .locator("[data-artwork-id]")
        .evaluateAll((els) => els.slice(0, 4).map((x) => x.dataset.artworkId));
      assert.equal(ids.length, 4);
      for (const id of ids) await click("#artwork-" + id + " .save-pick");
      await click("#open-board");
      assert.deepEqual(await order(), ids);
      await visible("#board-split");
      const previewsReady = () =>
        p.waitForFunction(
          () =>
            document.querySelectorAll("#board-view img").length === 2 &&
            !document.querySelector("#board-split").disabled,
        );
      await previewsReady();
      await p.selectOption("#board-left", { value: ids[2] });
      await p.selectOption("#board-right", { value: ids[3] });
      await previewsReady();
      await p.selectOption("#board-left", { value: ids[3] });
      await previewsReady();
      assert.equal(await p.inputValue("#board-right"), ids[2]);
      assert.deepEqual(await order(), ids);
      await click("#board-mode");
      assert(!(await p.isVisible("#board-split")));
      assert(
        await p
          .locator("#board-view img")
          .evaluateAll(
            (images) =>
              images.length === 2 &&
              images.every(
                (image) => getComputedStyle(image).clipPath === "none",
              ) &&
              images[1].getBoundingClientRect().right <=
                images[0].getBoundingClientRect().left,
          ),
      );
      await click("#board-mode");
      await p.selectOption("#board-left", { value: ids[0] });
      await p.selectOption("#board-right", { value: ids[1] });
      await previewsReady();
      if (process.env.SHOTS) {
        await p.screenshot({ path: engine.name() + "-board.png" });
        await p.locator("#board-split").scrollIntoViewIfNeeded();
        await p.screenshot({ path: engine.name() + "-compare.png" });
      }
      await p.locator("#board-split").press("ArrowRight");
      assert.equal(await p.inputValue("#board-split"), "51");
      assert(
        await p.evaluate(() => {
          const el = document.querySelector("#maestro-board");
          return el.scrollWidth <= el.clientWidth + 1;
        }),
      );
      await click("[data-down]");
      const swapped = [ids[1], ids[0], ...ids.slice(2)];
      assert.deepEqual(await order(), swapped);
      await click("[data-remove]");
      assert.deepEqual(await order(), swapped.slice(1));
      await click("#board-undo");
      assert.deepEqual(await order(), swapped);
      await click("#board-copy");
      assert(
        await p.evaluate(() => {
          const msg = document
            .querySelector("#board-message")
            .getBoundingClientRect();
          const box = document
            .querySelector("#maestro-board")
            .getBoundingClientRect();
          return msg.bottom <= box.bottom + 1 && msg.top >= box.top;
        }),
      );
      const url = await p.inputValue("#board-url");
      assert.equal(await p.evaluate(() => window.clip), url);
      assert.equal(new URL(url).searchParams.get("board"), swapped.join(","));
      for (const mode of ["wheel", "slots"]) await click("#board-" + mode);
      await p.waitForFunction(() => window.saved.length === 2);
      const files = await p.evaluate(() => window.saved);
      for (const [name, file] of files) {
        assert.equal(file.slots, name.includes("slots"));
        assert.equal(file.catalogue, digest);
        assert.deepEqual(
          file.records.map((x) => x.id),
          swapped,
        );
        assert.equal(file.format, "maestro.artwork-board/1");
      }
      for (const bad of [
        "live-invalid",
        "absent",
        ids.slice(0, 2).join("%2C") + "&foo=1",
      ]) {
        await p.fill(
          "#board-link",
          "https://composer.loftwah.com/share?board=" + bad,
        );
        await click("#board-review");
        assert.equal(await p.isVisible("#board-apply"), false);
      }
      const one = "https://composer.loftwah.com/share?board=" + ids[0];
      await p.fill("#board-link", one);
      await click("#board-review");
      assert.deepEqual(await order(), swapped);
      await p.fill("#board-link", one + "X");
      assert.equal(await p.isVisible("#board-apply"), false);
      await p.fill("#board-link", one);
      await click("#board-review");
      await click("#board-apply");
      assert.deepEqual(await order(), [ids[0]]);
      assert(await p.isDisabled("#board-wheel"));
      await click("#board-picks");
      assert.deepEqual(await order(), ids);
      for (const extra of [["live-aaa"], ["unknown"], [...ids, "other"]]) {
        await p.evaluate((x) => window.testPicks(x), extra);
        await click("#board-picks");
        assert.deepEqual(await order(), ids);
      }
      await p.evaluate((x) => window.breakCredit(x), ids[0]);
      await click("#board-wheel");
      assert.equal(await p.evaluate(() => window.saved.length), 2);
      await click("#board-close");
      assert.equal(new URL(p.url()).origin, origin);
      assert.deepEqual(errors, []);
      console.log(
        "PASS",
        engine.name(),
        "archive picks, slider keyboard, order, undo, link review, Spin exports, invalid and incomplete rejection, zero external requests",
      );
    } finally {
      await b.close();
    }
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
