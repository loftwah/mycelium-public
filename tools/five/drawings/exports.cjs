const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  [folder, engine, mode] = process.argv.slice(2);
const rid = JSON.parse(fs.readFileSync(folder + "/local.log")).active;
(async () => {
  const b = await require("playwright")[engine].launch();
  try {
    const { page, f, call } = await require(process.env.LDRAW_HOST).open(
      b,
      rid,
    );
    const dialogs = [];
    page.on("dialog", async (d) => {
      dialogs.push(d.message());
      await d.dismiss();
    });
    await f.locator("#open-draft:enabled").waitFor({ state: "attached" });
    await page.waitForTimeout(600);
    const initial = await call("openDrawing", { previous: false });
    assert(initial.status === 200 && !initial.data && !initial.previous);
    await f
      .locator("input[accept*=excalidraw]")
      .first()
      .setInputFiles(
        require("node:path").join(
          __dirname,
          "../examples/architecture-bound.excalidraw",
        ),
      );
    await f.getByRole("button", { name: "Open drawing", exact: true }).click();
    await page.waitForTimeout(950);
    await page.context().setOffline(true);
    const save = f.locator('[aria-keyshortcuts="Meta+S Control+S"]');
    if (mode === "local") {
      await f.evaluate(() => {
        window.keepSave = window.saveToHost;
        window.saveToHost = async () => {
          throw Error("refused");
        };
      });
      await save.click();
      await page.waitForTimeout(600);
      console.log(
        "status",
        (await f.locator("body").innerText())
          .split("\n")
          .filter((t) =>
            /saved an editable|not confirmed|could not save/i.test(t),
          ),
        dialogs,
      );

      await f
        .getByText(/not confirmed/i)
        .first()
        .waitFor({ timeout: 2500 });
      await f.evaluate(() => {
        window.saveToHost = window.keepSave;
      });
    }
    const [d] = await Promise.all([
      page.waitForEvent("download"),
      save.click(),
    ]);
    const prefix = folder + "/" + mode + "-" + engine;
    await d.saveAs(prefix + ".excalidraw");
    const btn = (name) => f.getByRole("button", { name, exact: true });
    for (const kind of ["PNG", "SVG"]) {
      await btn("Export " + kind).click();
      const action = btn("Download " + kind);
      await action.waitFor();
      const modal = f.locator(".preview-actions").locator("..");
      if (mode === "local") {
        await f.evaluate(() => {
          window.saveToHost = async () => {
            throw Error("refused");
          };
        });
        await action.click();
        await modal
          .getByText(/not confirmed/)
          .first()
          .waitFor({ timeout: 4000 });
        await f.evaluate(() => {
          window.saveToHost = window.keepSave;
        });
      }
      const [image] = await Promise.all([
        page.waitForEvent("download"),
        action.click(),
      ]);
      await image.saveAs(prefix + "." + kind.toLowerCase());
      await modal
        .getByText(/Check Downloads for drawing/)
        .first()
        .waitFor();
      const [edit] = await Promise.all([
        page.waitForEvent("download"),
        btn("Save editable drawing").click(),
      ]);
      await edit.saveAs(prefix + "-" + kind + ".excalidraw");
      await btn("Close export preview").click();
      console.log("PASS", kind, "and editable copy");
    }
    await page.context().setOffline(false);
    assert.deepEqual(await call("openDrawing", { previous: false }), initial);
    assert.deepEqual(dialogs, []);
    console.log("PASS save retry");
  } finally {
    await b.close();
  }
})();
