const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("fs"),
  crypto = require("crypto");
const [r, where] = process.argv.slice(2),
  out = r + "/live-" + where;
assert(["local", "remote"].includes(where));
fs.mkdirSync(out, { recursive: true });
const rid = JSON.parse(fs.readFileSync(r + "/share/local.log")).active;
const { open } = require(process.env.SHARE_HOST);
const file = require("node:path").resolve(
  __dirname,
  "../../../launch-kit/examples/field-landscape.png",
);
const sha256 = crypto
  .createHash("sha256")
  .update(fs.readFileSync(file))
  .digest("hex");
const title = "Field notes · " + crypto.randomUUID().slice(0, 10);
const meta = {
  title,
  credit: "Launch Kit sample",
  alt: "Example layout for Field Notes",
  rights: "Private installation test only",
};
(async () => {
  const b = await chromium.launch(),
    c = await webkit.launch();
  let a, d, start, base;
  const shot = (x, n) =>
    x.page.screenshot({ path: out + "/" + n + ".jpg", quality: 91 });
  try {
    a = await open(b, rid);
    const { page, f, call } = a,
      L = (s) => f.locator(s),
      click = (s) => L(s).click();
    start = await call("library", {});
    assert(start.owner);
    assert.equal(start.items.length, 0);
    base = await call("loadShelf", {});
    await click("#add-artwork");
    await L("#image-file").setInputFiles(file);
    for (const [k, v] of Object.entries(meta)) await L("#image-" + k).fill(v);
    await click("#review-upload");
    await L("#confirm-rights").check();
    await shot(a, "upload");
    await click("#confirm-upload");
    await L("[data-artwork-open]").filter({ hasText: title }).waitFor();
    const item = (await call("library", {})).items.find(
      (x) => x.title === title,
    );
    assert.equal(item.sha256, sha256);
    assert(item.parts > 1);
    const { id, revision } = item;
    fs.writeFileSync(
      out + "/sample.json",
      JSON.stringify({ ...meta, id, revision, sha256 }),
    );
    const pick = (x) => "#artwork-" + x + " .save-pick";
    await click(pick(id));
    await click("#open-board");
    await L("#maestro-board")
      .getByText(/Remove any live/)
      .waitFor();
    assert(!(await L("#board-link").inputValue()).includes(id));
    await click("#board-close");
    await click("#private-sheet");
    const download = async (x, n) => {
      const [dl] = await Promise.all([
        x.page.waitForEvent("download"),
        x.f.click("#private-download"),
      ]);
      assert.equal(dl.suggestedFilename(), "private-contact-sheet.zip");
      await dl.saveAs(out + "/" + n + ".zip");
      await x.f
        .locator("#private-status")
        .filter({ hasText: "Check Downloads" })
        .waitFor();
      console.log("PASS", n);
    };
    await shot(a, "single");
    await download(a, "one");
    await shot(a, "saved");
    await click("#private-close");
    d = await open(c, rid);
    await d.page.setViewportSize({ width: 390, height: 844 });
    const D = (s) => d.f.locator(s),
      go = (s) => D(s).click();
    let count = 0;
    d.page.on("download", () => count++);
    await go(pick(id));
    await D("#scope").selectOption("files");
    async function toggle(x) {
      await D("[name=art]").first().fill(x);
      await go(pick(x));
    }
    const missing = "cloudflare-cost-audit-cover";
    await toggle(missing);
    await go("#private-sheet");
    assert(await D("#private-download").isDisabled());
    assert.match(await D("#private-status").innerText(), /Preview unavailable/);
    await go("#private-close");
    await toggle(missing);
    for (const k of ["fast-food", "sunbury", "torquay", "essendon"])
      await toggle("composer-spin-arcade-" + k);
    await go("#private-sheet");
    assert(await D("#private-download").isDisabled());
    assert.match(await D("#private-status").innerText(), /one to four/);
    await go("#private-close");
    await toggle("composer-spin-arcade-essendon");
    await go("#private-sheet");
    assert(
      await D("#private-export").evaluate(
        (x) => x.scrollWidth <= x.clientWidth,
      ),
    );
    await shot(d, "mixed");
    await download(d, "mixed");
    const status = (msg) =>
      D("#private-status").filter({ hasText: msg }).waitFor();
    if (where === "local") {
      await d.f.evaluate(() => {
        const original = window.callShare;
        window.callShare = async (m, i) => {
          if (window.delay === m) {
            window.held = true;
            await new Promise((resolve) => (window.resume = resolve));
          }
          const v = await original(m, i);
          if (window.corrupt && m === "readPart")
            return {
              ...v,
              bytes: (v.bytes[0] === "A" ? "B" : "A") + v.bytes.slice(1),
            };
          return v;
        };
      });
      const hold = async (m) => {
        await d.f.evaluate((m) => {
          window.delay = m;
          window.held = false;
        }, m);
        await go("#private-download");
        await d.f.waitForFunction(() => window.held);
      };
      await hold("readPart");
      await go("#private-close");
      await d.f.evaluate(() => {
        window.delay = null;
        window.resume();
      });
      await status("cancelled");
      await d.f.evaluate(() => (window.corrupt = true));
      await go("#private-download");
      await status("Could not verify");
      await d.f.evaluate(() => (window.corrupt = false));
      await hold("library");
      console.log("PASS cancel, corrupt, reached final library check");
    }
    await L("[data-artwork-open]").filter({ hasText: title }).click();
    await click("#show-withdraw");
    await shot(a, "withdraw");
    await click("#confirm-withdraw");
    await L("#review").waitFor({ state: "hidden" });
    if (where === "local") await d.f.evaluate(() => window.resume());
    else await go("#private-download");
    await status("Could not verify");
    assert.equal(count, 1);
    await shot(d, "refused");
    assert.equal(
      (await d.call("readPart", { id, revision, index: 0 })).status,
      410,
    );
    console.log(
      "PASS public link guard, missing, five, withdrawal, no second download",
    );
  } catch (e) {
    if (start?.items?.length === 0)
      for (const x of [a, d])
        if (x) await shot(x, x === a ? "error-a" : "error-d").catch(() => {});
    throw e;
  } finally {
    try {
      if (base) {
        let rows = (await a.call("library", {})).items;
        const match = rows.find(
          (x) => x.title === title && x.sha256 === sha256,
        );
        if (match)
          await a.call("withdrawArtwork", {
            id: match.id,
            revision: match.revision,
          });
        assert.deepEqual((await a.call("library", {})).items, start.items);
        assert.deepEqual(await a.call("loadShelf", {}), base);
        console.log("PASS library restored, shelf unchanged");
      }
    } finally {
      await b.close();
      await c.close();
    }
  }
})().catch((e) => {
  console.log(e.stack.slice(0, 600));
  process.exitCode = 1;
});
