const fs = require("node:fs"),
  crypto = require("node:crypto"),
  assert = require("node:assert/strict");
const { chromium, webkit } = require("playwright");
const rows = require("./previews.json");
const rid = JSON.parse(
  fs.readFileSync(process.argv[2] + "/share/local.log"),
).active;
const sha = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const picks = [
  "woodhouse-art-1326",
  "composer-media-studio",
  "share-edition-liferaft-recover-one-sticker",
];
const slots = picks.map((id) => rows.findIndex((r) => r.id === id));
const chunks = [Buffer.from("SHAREPV1")];
for (const index of slots) {
  const x = rows[index],
    data = fs.readFileSync("thumbs/" + x.id),
    header = Buffer.alloc(4);
  assert.equal(sha(data), x.sha);
  header.writeUInt32BE(index);
  chunks.push(header, data);
}
const pack = Buffer.concat(chunks);
const file = (buffer) => ({
  name: "test.share-previews",
  mimeType: "application/octet-stream",
  buffer,
});
async function run(engine, touch) {
  const b = await engine.launch();
  try {
    const { page, f, call } = await require(process.env.SHARE_HOST).open(
      {
        newPage: () =>
          b.newPage({
            hasTouch: touch,
            viewport: touch
              ? { width: 390, height: 844 }
              : { width: 1300, height: 950 },
            reducedMotion: "reduce",
          }),
      },
      rid,
    );
    assert.equal(new URL(page.url()).hostname, "127.0.0.1");
    page.setDefaultTimeout(12000);
    const tap = (loc) => loc.first()[touch ? "tap" : "click"]();
    const report = () => call("archiveImages", {});
    await f.waitForSelector("#keep-view:enabled", { state: "attached" });
    const panel = f.locator("#preview-restore");
    const input = panel.locator("[type=file]"),
      start = panel.getByText("Restore previews", { exact: true });
    if (!touch) {
      await tap(panel.locator("summary"));
      const before = await report();
      const damaged = Buffer.from(pack);
      damaged[damaged.length - 1] ^= 1;
      await input.setInputFiles(file(damaged));
      await panel.getByText(/could not be verified/).waitFor();
      assert(await start.isDisabled());
      assert.deepEqual(await report(), before);
      await input.setInputFiles(file(pack));
      await panel.getByText(/3 verified/).waitFor();
      await tap(start);
      await panel.getByText(/3 previews ready/).waitFor();
      const after = await report();
      assert(slots.every((i) => after.previews[i] === "1"));
      assert.deepEqual(after.ready, before.ready);
      console.log(
        "PASS damaged pack refused, clean pack restored with originals unchanged",
      );
      await tap(panel.locator("summary"));
    }
    await tap(f.locator("#see-archive"));
    await f.selectOption("#scope", "files");
    const search = f.locator(".gallery-controls [name=art]");
    for (const index of slots) {
      const row = rows[index];
      await search.fill(row.id);
      await search.press("Enter");
      const tile = f.locator("#artwork-" + row.id);
      await tile.scrollIntoViewIfNeeded();
      await tile
        .locator('img[data-archive-verified="' + row.sha + '"]')
        .waitFor();
      await tap(tile.locator(".save-pick"));
      await tap(tile.locator("[data-artwork-open]"));
      await f
        .getByText("Preview · SHA-256 matches this snapshot", { exact: true })
        .first()
        .waitFor();
      const save = f.locator("#download-image");
      assert.equal(await save.innerText(), "Save preview");
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        tap(save),
      ]);
      assert.equal(sha(fs.readFileSync(await download.path())), row.sha);
      assert.equal(download.suggestedFilename(), row.id + "." + row.ext);
      await page.keyboard.press("Escape");
      console.log(
        "PASS",
        engine.name(),
        row.id,
        "gallery, detail and exact bytes",
      );
    }
    await f.locator("#open-board").evaluate(() => {
      window.boardFiles = new Map();
      const create = URL.createObjectURL.bind(URL);
      URL.createObjectURL = (blob) => {
        const url = create(blob);
        window.boardFiles.set(url, blob);
        return url;
      };
    });
    await tap(f.locator("#open-board"));
    await f.locator("#board-split").waitFor();
    await f.locator("#board-view img").nth(1).waitFor();
    await tap(f.locator("#board-mode"));
    const hashes = await f
      .locator("#board-view img")
      .evaluateAll(async (imgs) =>
        Promise.all(
          imgs.map(async (img) => {
            await img.decode();
            const data = await window.boardFiles.get(img.src).arrayBuffer();
            return Array.from(
              new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
              (b) => b.toString(16).padStart(2, "0"),
            ).join("");
          }),
        ),
      );
    assert.equal(new Set(hashes).size, 2);
    assert(hashes.every((h) => slots.some((i) => rows[i].sha === h)));
    console.log("PASS", engine.name(), "two verified previews side by side");
  } finally {
    await b.close();
  }
}
run(chromium, false)
  .then(() => run(webkit, true))
  .catch((e) => {
    console.error(e.stack.slice(0, 700));
    process.exitCode = 1;
  });
