// Fresh Playwright profiles. Only the standalone control writes a fictional scene.
const { chromium, webkit } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { buildSync } = require("../legacy/node_modules/esbuild");
const path = require("node:path");
const source = process.env.LDRAW_SOURCE;
const script = buildSync({
  entryPoints: [path.join(source, "src/storage.ts")],
  bundle: true,
  write: false,
  format: "iife",
  globalName: "originalStorage",
}).outputFiles[0].text;
const scene = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, "../examples/architecture-bound.excalidraw"),
  ),
);
const rid = JSON.parse(fs.readFileSync(process.argv[2])).active;
async function probe() {
  const result = {};
  for (const key of ["localStorage", "sessionStorage", "indexedDB"]) {
    try {
      if (key === "indexedDB") {
        await new Promise((resolve, reject) => {
          const req = indexedDB.open("ldraw-availability-test", 1);
          req.onsuccess = () => {
            req.result.close();
            resolve();
          };
          req.onerror = () => reject(req.error);
        });
      } else window[key].getItem("ldraw-availability-test");
      result[key] = "available";
    } catch (e) {
      result[key] = e.name;
    }
  }
  return result;
}
(async () => {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const ref = await browser.newPage();
      await ref.route("**/*", (r) =>
        r.fulfill({
          body: "<!doctype html><title>Isolated LDraw</title>",
          contentType: "text/html",
        }),
      );
      await ref.goto("https://drawing.example.invalid/");
      await ref.addScriptTag({ content: script });
      assert.equal((await ref.evaluate(probe)).indexedDB, "available");
      assert.equal(
        await ref.evaluate(
          (scene) => originalStorage.writeDraft(scene, 0),
          scene,
        ),
        1,
      );
      await ref.reload();
      await ref.addScriptTag({ content: script });
      const draft = await ref.evaluate(() => originalStorage.readDraft());
      assert.equal(draft.revision, 1);
      assert.deepEqual(draft.scene.elements, scene.elements);
      const next = structuredClone(scene);
      next.elements[0].x += 12;
      assert.equal(
        await ref.evaluate(
          (scene) => originalStorage.writeDraft(scene, 1),
          next,
        ),
        2,
      );
      await assert.rejects(
        ref.evaluate((scene) => originalStorage.writeDraft(scene, 1), scene),
        /Another tab saved/,
      );
      const current = await ref.evaluate(() => originalStorage.readDraft());
      assert.equal(current.revision, 2);
      assert.deepEqual(current.scene.elements, next.elements);
      // Corrupt only the current record in this new fictional control profile.
      await ref.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const r = indexedDB.open("ldraw-local-v1", 1);
            r.onerror = () => reject(r.error);
            r.onsuccess = () => {
              const db = r.result;
              const t = db.transaction("drafts", "readwrite");
              const store = t.objectStore("drafts");
              const read = store.get("current");
              read.onsuccess = () =>
                store.put({ ...read.result, scene: null }, "current");
              t.oncomplete = () => {
                db.close();
                resolve();
              };
              t.onabort = () => reject(t.error);
            };
          }),
      );
      await ref.reload();
      await ref.addScriptTag({ content: script });
      const recovered = await ref.evaluate(() => originalStorage.readDraft());
      assert.equal(recovered.recovered, true);
      assert.equal(recovered.revision, 2);
      assert.deepEqual(recovered.scene.elements, scene.elements);
      const { f } = await require(process.env.LDRAW_HOST).open(browser, rid);
      await f.locator("#open-draft:enabled").waitFor({ state: "attached" });
      const available = await f.evaluate(probe);
      console.log(
        engine.name(),
        rid,
        "original revision and recovery passed for",
        draft.scene.elements.length,
        "elements. Installed frame",
        JSON.stringify(available),
      );
    } finally {
      await browser.close();
    }
  }
})().catch((e) => {
  console.error(e.stack.slice(0, 440));
  process.exitCode = 1;
});
