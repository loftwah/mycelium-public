const { chromium, webkit } = require("playwright"),
  fs = require("node:fs"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto");
const [r, where, only] = process.argv.slice(2),
  files = require("./formats.json");
const rid = JSON.parse(fs.readFileSync(r + "/share/local.log")).active;
async function run(engine) {
  const b = await engine.launch();
  try {
    const touch = where === "trial" && engine === webkit;
    const { page, f } = await (
      where === "trial"
        ? require("../standard/preview-host.cjs")
        : require(process.env.SHARE_HOST)
    ).open(b, rid, touch);
    if (engine === webkit)
      await page.setViewportSize({ width: 390, height: 844 });
    const l = (s) => f.locator(s).first(),
      click = (s) => (touch ? l(s).tap() : l(s).click());
    async function save(name) {
      await click("#download-image");
      if (touch) {
        const prompt = page.getByText(
          "Save “" + name + "” from Maestro Share?",
          { exact: true },
        );
        const confirm = page.getByRole("button", { name: "Save", exact: true });
        await prompt.waitFor();
        await confirm.tap();
      }
    }
    if (where !== "trial") await click("#see-archive");
    await f.waitForFunction(() =>
      document.body.textContent.includes("113 alternate formats"),
    );
    await l("#scope").selectOption("files");
    const sample = [files[0], files[6], files.at(-1)];
    for (const x of sample) {
      await l("[name=art]").fill(x.id);
      await click("#artwork-" + x.id + " [data-artwork-open]");
      const picker = l("#artwork-format");
      await l("#download-image:enabled").waitFor();
      assert.equal(await picker.inputValue(), "0");
      if (["local", "trial"].includes(where) && x === sample[0]) {
        await f.evaluate(() => {
          const orig = window.callShare;
          window.callShare = async (m, i) =>
            m === "archivePart" ? { status: 200, bytes: "AAAA" } : orig(m, i);
          window.restoreMethod = () => (window.callShare = orig);
        });
        await picker.selectOption("1");
        await l("#review").filter({ hasText: "File check failed" }).waitFor();
        assert(await l("#download-image").isDisabled());
        await f.evaluate(() => window.restoreMethod());
        await picker.selectOption("0");
        await l("#download-image:enabled").waitFor();
        console.log("PASS failed format disabled", engine.name());
      }
      await picker.selectOption(String(x.slot === 1 ? 2 : 1));
      await picker.selectOption(String(x.slot));
      await l("#download-image:enabled").waitFor();
      assert((await l("#review").innerText()).includes(x.sha));
      assert(
        await l("#review img").evaluate(
          (i) => i.naturalWidth > 0 && i.naturalHeight > 0,
        ),
      );
      assert(
        await picker.evaluate(
          (i) => i.getBoundingClientRect().right <= innerWidth,
        ),
      );
      if (x === sample[0])
        await page.screenshot({
          path: r + "/" + where + "-" + engine.name() + ".jpg",
          quality: 90,
        });
      const [dl] = await Promise.all([
        page.waitForEvent("download"),
        save(x.id + "-" + x.slot + "." + x.ext),
      ]);
      assert.equal(dl.suggestedFilename(), x.id + "-" + x.slot + "." + x.ext);
      assert.equal(
        crypto
          .createHash("sha256")
          .update(fs.readFileSync(await dl.path()))
          .digest("hex"),
        x.sha,
      );
      await picker.selectOption("0");
      await l("#download-image:enabled").waitFor();
      assert.match(
        await l("#review").innerText(),
        /Original · SHA-256 matches/,
      );
      const original = require("./manifest.json").find(
        (row) => row.id === x.id,
      );
      if (original && where === "trial") {
        const [download] = await Promise.all([
          page.waitForEvent("download"),
          save(x.id + "." + original.ext),
        ]);
        assert.equal(download.suggestedFilename(), x.id + "." + original.ext);
        assert.equal(
          crypto
            .createHash("sha256")
            .update(fs.readFileSync(await download.path()))
            .digest("hex"),
          original.sha,
        );
        console.log("PASS restored original", engine.name(), x.id);
      }
      await click(".proof header button");
      console.log("PASS selected format", engine.name(), x.id, x.slot, x.size);
    }
  } finally {
    await b.close();
  }
}
(async () => {
  for (const e of [chromium, webkit])
    if (!only || only === e.name()) await run(e);
})();
