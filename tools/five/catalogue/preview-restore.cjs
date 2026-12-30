// Isolated host only. Exercise the file chooser, interrupt and resume from disk.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");
const rows = require("./previews.json");
const [folder, path] = process.argv.slice(2);
const rid = JSON.parse(fs.readFileSync(folder + "/share/local.log")).active;
const startTime = Date.now();
async function run() {
  const b = await chromium.launch();
  try {
    const { f, page, call } = await require(process.env.SHARE_HOST).open(
      b,
      rid,
    );
    assert(
      ["http://127.0.0.1:19625", "http://127.0.0.1:19633"].includes(
        new URL(page.url()).origin,
      ),
    );
    page.setDefaultTimeout(18000);
    await f.waitForSelector("#keep-view:enabled", { state: "attached" });
    const info = async () => {
      const x = await call("archiveImages", {});
      assert.equal(x.status, 200);
      assert.equal(x.previews.length, rows.length);
      return [...x.previews].filter((x) => x === "1").length;
    };
    const panel = f.locator("#preview-restore"),
      summary = panel.locator("output");
    const start = panel.getByText("Restore previews", { exact: true });
    const cancel = panel.getByText("Stop", { exact: true });
    await panel.locator("summary").click();
    const [picker] = await Promise.all([
      page.waitForEvent("filechooser"),
      panel.locator("[type=file]").click(),
    ]);
    await picker.setFiles(path);
    await panel
      .getByText(new RegExp(rows.length + " verified"))
      .waitFor({ timeout: 180000 });
    const initial = await info();
    console.log("CHECKED", initial, Date.now() - startTime);
    if (initial + 100 < rows.length) {
      await start.click();
      await panel.getByText(/of .* previews checked/).waitFor();
      await cancel.click();
      await panel.getByText(/^Stopped/).waitFor();
      const partial = await info();
      assert(partial >= initial && partial < rows.length);
      console.log("STOPPED", partial);
    }
    await start.click();
    let last = -1;
    for (;;) {
      const disk = fs.statfsSync(".");
      if (
        disk.bavail * disk.bsize < 240 * 1024 * 1024 &&
        (await cancel.isVisible())
      ) {
        await cancel.click();
        await panel.getByText(/^Stopped/).waitFor();
        throw Error(
          "Restore stopped for disk space. Keep the host and resume from the same pack.",
        );
      }
      const message = await summary.innerText();
      if (message.includes("previews ready.")) break;
      if (/interrupted|could not|Stopped/.test(message)) throw Error(message);
      const progress = Math.floor(parseInt(message) / 100);
      if (progress !== last)
        console.log("PROGRESS", message, Date.now() - startTime);
      last = progress;
      if (Date.now() - startTime > 1800000)
        throw Error("Restore did not finish in 30 minutes");
      await page.waitForTimeout(1250);
    }
    assert.equal(await info(), rows.length);
    console.log("PASS", rows.length, "restored", Date.now() - startTime);
  } finally {
    await b.close();
  }
}
run().catch((e) => {
  console.error(e.stack.slice(0, 650));
  process.exitCode = 1;
});
