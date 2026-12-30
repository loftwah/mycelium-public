import { chromium, webkit, installations } from "./trial-host.mjs";
import host from "./preview-host.cjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { unzip } from "../sheets/upstream/archive.mjs";
const fixtures = process.argv[2];
const ids = [
  "woodhouse-art-1326",
  "composer-media-studio",
  "share-edition-liferaft-recover-one-sticker",
];
const release = (await installations()).find(
  (r) => r.installationId === "maestro-share",
).release.releaseId;
const path = (id, ext) => join(fixtures, id + "." + ext);
async function restore() {
  const b = await chromium.launch();
  try {
    const { f, page, call } = await host.open(b, release);
    page.setDefaultTimeout(60000);
    const section = f.locator("#original-restore");
    await section.locator("summary").click();
    const picker = section.locator("input");
    const button = section.getByRole("button", {
      name: "Restore selected originals",
    });
    const output = section.locator("output");
    const first = async (id) =>
      (await call("readDetailPart", { id: "original/" + id, index: 0 })).status;
    const initial = await first(ids[0]);
    const wrong = Buffer.from(readFileSync(path(ids[0], "png")));
    wrong[wrong.length - 1] ^= 1;
    await picker.setInputFiles({
      name: ids[0] + ".png",
      mimeType: "image/png",
      buffer: wrong,
    });
    await button.click();
    await output.filter({ hasText: "0 ready. 1 unmatched" }).waitFor();
    assert.equal(await first(ids[0]), initial);
    console.log("PASS altered file skipped");
    if (initial === 404) {
      await f.evaluate(() => {
        const real = window.callShare;
        window.resumeWrites = () => {
          window.callShare = real;
        };
        window.callShare = (m, p) =>
          m === "installDetailPart" && p.index === 1
            ? Promise.resolve({ status: 503 })
            : real(m, p);
      });
      await picker.setInputFiles(path(ids[0], "png"));
      await button.click();
      await output.filter({ hasText: "Restore interrupted" }).waitFor();
      assert.equal(await first(ids[0]), 404);
      await f.evaluate(() => window.resumeWrites());
      console.log("PASS interrupted upload unavailable");
    }
    await picker.setInputFiles(ids.map((id) => path(id, "png")));
    await button.click();
    await output.filter({ hasText: "3 ready. 0 unmatched" }).waitFor();
    for (const id of ids) assert.equal(await first(id), 200);
    console.log("PASS three originals verified");
  } finally {
    await b.close();
  }
}
async function check(engine) {
  const b = await engine.launch();
  try {
    const touch = engine === webkit;
    const { page, f } = await host.open(b, release, touch);
    if (touch) await page.setViewportSize({ width: 390, height: 844 });
    page.setDefaultTimeout(30000);
    const click = (el) => (touch ? el.first().tap() : el.first().click());
    await f.selectOption("#scope", "files");
    for (const id of ids) {
      const search = f.locator(".gallery-controls [name=art]");
      await search.fill(id);
      await search.press("Enter");
      await click(f.locator("#artwork-" + id + " [data-artwork-open]"));
      const dialog = f.locator("dialog[aria-label='Artwork review']");
      await click(
        dialog.getByText("Original files and post kit", { exact: true }),
      );
      const save = dialog.locator("[data-save-original]");
      await save.waitFor();
      const download = async (el, name) => {
        const pending = page.waitForEvent("download");
        await click(el);
        if (touch) {
          const prompt = page.getByText(
            "Save “" + name + "” from Maestro Share?",
            { exact: true },
          );
          if (
            await Promise.race([
              pending.then(() => false),
              prompt.waitFor().then(() => true),
            ])
          )
            await page.getByRole("button", { name: "Save", exact: true }).tap();
        }
        const file = await pending;
        assert.equal(file.suggestedFilename(), name);
        return readFileSync(await file.path());
      };
      const original = readFileSync(path(id, "png"));
      assert(original.equals(await download(save, id + ".png")));
      const files = unzip(
        new Uint8Array(
          await download(
            dialog.locator("[data-kit]"),
            id + "-post-package.zip",
          ),
        ),
      );
      const ref = unzip(new Uint8Array(readFileSync(path(id, "zip"))));
      const manifest = (items) =>
        JSON.parse(Buffer.from(items.get("provenance.json")));
      const current = manifest(files);
      assert.match(current.note, /not checked/);
      assert.deepEqual(current, { ...manifest(ref), note: current.note });
      assert.equal(files.size, 3);
      assert(
        Buffer.from(files.get("post-text.txt")).equals(
          ref.get("post-text.txt"),
        ),
      );
      assert(original.equals(files.get(current.artworkFile)));
      assert(original.equals(ref.get(current.artworkFile)));
      console.log(
        "PASS",
        engine.name(),
        id,
        original.length,
        "original and kit",
      );
      await click(dialog.locator("header button"));
    }
  } finally {
    await b.close();
  }
}
assert(
  process.argv.length === 3 ||
    (process.argv.length === 4 && process.argv[3] === "--read-only"),
);
if (process.argv[3] !== "--read-only") await restore();
await check(chromium);
await check(webkit);
