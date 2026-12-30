const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const rid = JSON.parse(fs.readFileSync(process.argv[2])).active;
async function exercise(engine) {
  const open = require(process.env.LDRAW_HOST).open;
  const b = await engine.launch();
  try {
    let page, f;
    async function launch() {
      ({ page, f } = await open(b, rid));
      page.setDefaultTimeout(9500);
      page.on("pageerror", (e) => console.log(e.message.slice(0, 110)));
      await showLibrary();
    }
    async function showLibrary() {
      await f.locator("#open-draft:enabled").waitFor({ state: "attached" });
      await f.locator('button[title*="Portfolio artwork"]').click();
      await f.getByText("Personal library", { exact: true }).click();
      await f.locator(".sidebar .dropdown-menu-button").waitFor();
      await f.locator("#library-storage-note").waitFor({ state: "visible" });
    }
    async function menu(label) {
      await f.locator(".sidebar .dropdown-menu-button").click();
      await f
        .locator(".dropdown-menu")
        .getByText(label, { exact: true })
        .click();
    }
    async function save() {
      const pending = page.waitForEvent("download");
      await menu("Save to...");
      const dl = await pending;
      assert.equal(dl.suggestedFilename(), "library.excalidrawlib");
      const lib = JSON.parse(fs.readFileSync(await dl.path()));
      assert.equal(lib.type, "excalidrawlib");
      assert.equal(lib.version, 2);
      return lib;
    }
    async function load(lib) {
      const pending = page.waitForEvent("filechooser");
      await menu("Open");
      const chooser = await pending;
      await chooser.setFiles({
        name: "sample.excalidrawlib",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(lib)),
      });
      await f.waitForTimeout(500);
    }
    await launch();
    const initial = await save();
    assert.equal(initial.libraryItems.length, 58);
    const rect = initial.libraryItems
      .flatMap((i) => i.elements)
      .find((e) => e.type === "rectangle");
    assert(rect);
    const seed = {
      ...initial,
      libraryItems: [1, 2].map((n) => ({
        id: "local-piece-" + n,
        name: "Private marker " + n,
        created: 1700000000000 + n,
        status: "unpublished",
        elements: [
          {
            ...rect,
            id: "local-rect-" + n,
            groupIds: [],
            boundElements: null,
            versionNonce: 6040 + n,
            seed: 9200 + n,
            x: n * 10,
            y: n * 3,
            backgroundColor: n === 1 ? "#ff6600" : "#aaff00",
          },
        ],
      })),
    };
    await load(seed);
    const first = await save();
    console.log(
      "first",
      first.libraryItems.length,
      first.libraryItems
        .filter((i) => i.status === "unpublished")
        .map((i) => i.id),
    );
    assert.equal(first.libraryItems.length, 60);
    await load(seed);
    const again = await save();
    assert.deepEqual(again.libraryItems, first.libraryItems);
    const frameUrl = f.url();
    await page.reload();
    await page
      .frameLocator("iframe")
      .first()
      .locator("#open-draft:enabled")
      .waitFor({ state: "attached" });
    f = page.frames().find((item) => item.url() === frameUrl);
    assert(f);
    await showLibrary();
    const refresh = await save();
    console.log("same profile after refresh", refresh.libraryItems.length);
    await load(first);
    const reopened = await save();
    assert.deepEqual(
      reopened.libraryItems.map((i) => i.id),
      first.libraryItems.map((i) => i.id),
    );
    await page.close();
    await launch();
    const cold = await save();
    console.log("cold", cold.libraryItems.length);
    await load(first);
    const restored = await save();
    console.log("restored", restored.libraryItems.length);
    assert.deepEqual(
      restored.libraryItems.map((i) => i.id),
      first.libraryItems.map((i) => i.id),
    );
    assert.deepEqual(
      restored.libraryItems.filter((i) => i.status === "unpublished"),
      first.libraryItems.filter((i) => i.status === "unpublished"),
    );
    assert.equal(restored.libraryItems.length, 60);
    await load(first);
    const repeated = await save();
    assert.deepEqual(repeated.libraryItems, restored.libraryItems);
    const modified = structuredClone(initial.libraryItems[0]);
    modified.elements[0].x += 35;
    modified.name = "My edited block";
    await load({ ...initial, libraryItems: [modified] });
    const withEdit = await save();
    assert.equal(withEdit.libraryItems.length, 61);
    assert(
      withEdit.libraryItems.some(
        (i) =>
          i.name === modified.name &&
          i.elements[0].x === modified.elements[0].x,
      ),
    );
    console.log("PASS", engine.name(), rid);
  } finally {
    await b.close();
  }
}
exercise(chromium)
  .then(() => exercise(webkit))
  .catch((e) => {
    console.error(e.stack.slice(0, 680));
    process.exitCode = 1;
  });
