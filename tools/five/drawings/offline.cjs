const assert = require("node:assert/strict"),
  fs = require("node:fs");
const [eng, base, mode] = process.argv.slice(2),
  dir = base + "/" + mode + "/" + eng + "/";
fs.mkdirSync(dir, { recursive: true });
(async () => {
  const b = await require("playwright")[eng].launch();
  const touch = process.argv[5] === "touch";
  let page;
  try {
    const {
      page: p,
      f,
      call,
    } = await require(process.env.LDRAW_HOST).open(
      touch ? { newPage: (opts) => b.newPage({ ...opts, hasTouch: true }) } : b,
      JSON.parse(fs.readFileSync(base + "/local.log")).active,
    );
    page = p;
    await f.locator("#open-draft:enabled").waitFor({ state: "attached" });
    const before = await call("openDrawing", { previous: false });
    assert(before.status === 200 && !before.data && !before.previous);
    page.setDefaultTimeout(7000);
    await page.waitForTimeout(800);
    const pick = f.locator("input[accept*=excalidraw]").first(),
      btn = (name) => f.getByRole("button", { name, exact: true }),
      wait = (t) => page.waitForTimeout(t);
    const open = async (file) => {
      await pick.setInputFiles(file);
      await btn("Open drawing").press("Enter");
      await wait(1150);
    };
    const download = async (name) => {
      const path = dir + name + ".excalidraw";
      const [d] = await Promise.all([
        page.waitForEvent("download"),
        f.locator('[aria-keyshortcuts="Meta+S Control+S"]').press("Enter"),
      ]);
      await d.saveAs(path);
      return JSON.parse(fs.readFileSync(path));
    };
    await open(
      require("node:path").join(
        __dirname,
        "../examples/architecture-bound.excalidraw",
      ),
    );
    await page.context().setOffline(true);
    const original = await download("start");
    assert.equal(original.elements.length, 45);
    let edited = original;

    const canvas = f.locator("canvas.excalidraw__canvas.interactive").first();
    if (touch) {
      await page.bringToFront();
      const box = await canvas.boundingBox();
      const tap = () =>
        page.touchscreen.tap(
          box.x + box.width * 0.66,
          box.y + box.height * 0.88,
        );
      await tap();
      await tap();
      const entry = f.locator("textarea.excalidraw-wysiwyg");
      await entry.fill("Field notes");
      await entry.press("Escape");
      await wait(600);
    } else {
      console.log(
        "canvas",
        await f
          .locator("canvas")
          .evaluateAll((c) => c.map((x) => x.className).slice(0, 4)),
      );
      await page.screenshot({ path: dir + "start.jpg" });
      const box = await canvas.boundingBox();
      await page.mouse.click(
        box.x + box.width * 0.68,
        box.y + box.height * 0.88,
      );
      await wait(200);
      await page.keyboard.press("r");
      await page.mouse.move(
        box.x + box.width * 0.58,
        box.y + box.height * 0.83,
      );
      await page.mouse.down();
      await page.mouse.move(
        box.x + box.width * 0.71,
        box.y + box.height * 0.91,
        {
          steps: 8,
        },
      );
      await page.mouse.up();
      await page.keyboard.press("Escape");
      await wait(450);
    }
    edited = await download("edited");
    assert.equal(edited.elements.length, 46);
    if (touch)
      assert(
        edited.elements.some(
          (e) => e.type === "text" && e.text === "Field notes",
        ),
      );
    const file = (data) => ({
      name: "test.excalidraw",
      mimeType: "application/json",
      buffer: Buffer.from(data),
    });
    const brokenBinding = structuredClone(original),
      brokenImage = structuredClone(original);
    brokenBinding.elements.find((e) => e.startBinding).startBinding.elementId =
      "not-in-this-scene";
    Object.values(brokenImage.files)[0].dataURL =
      "data:image/png;base64,SGVsbG8=";
    for (const [name, data, msg] of [
      [
        "binding",
        JSON.stringify(brokenBinding),
        /connector points to a missing shape/,
      ],
      ["png", JSON.stringify(brokenImage), /embedded image could not be read/],
      ["broken", '{"type":', /couldn’t read/],
      [
        "duplicate",
        JSON.stringify({
          ...original,
          elements: [...original.elements, original.elements[0]],
        }),
        /duplicate IDs/,
      ],
      [
        "missing",
        JSON.stringify({ ...original, files: {} }),
        /missing its embedded file/,
      ],
      [
        "limit",
        JSON.stringify({
          ...original,
          elements: Array(5001).fill(original.elements[0]),
        }),
        /5,000 element/,
      ],
      ["size", Buffer.alloc(20 * 1024 * 1024 + 1, 32), /smaller than 20 MB/],
    ]) {
      await pick.setInputFiles(file(data));
      await f.getByText(msg).first().waitFor();
      assert(!(await btn("Open drawing").isVisible()));
      const copy = await download(name);
      assert.deepEqual(copy.elements, edited.elements);
      assert.deepEqual(copy.files, edited.files);
      console.log("PASS", name, copy.elements.length);
    }
    await pick.setInputFiles(
      require("node:path").join(
        __dirname,
        "../examples/architecture-bound.excalidraw",
      ),
    );
    await btn("Cancel").press("Enter");
    assert.deepEqual((await download("cancel")).elements, edited.elements);
    await open(dir + "edited.excalidraw");
    const reopened = await download("reopened");
    const normalise = (scene) =>
      scene.elements.map((e) => ({
        ...e,
        boundElements: e.boundElements ?? [],
      }));
    assert.deepEqual(normalise(reopened), normalise(edited));
    assert.deepEqual(reopened.files, edited.files);
    console.log("PASS cancel and edited file reopen");
    if (touch) {
      await page.context().setOffline(false);
      assert.deepEqual(await call("openDrawing", { previous: false }), before);
      console.log("PASS touch text edit and imports, draft unchanged");
      return;
    }
    const rect = edited.elements.find(
      (e) => !original.elements.some((i) => i.id === e.id),
    );
    const get = (scene, id) =>
      scene.elements.find((e) => e.id === "composer-pipeline-" + id);
    const target = get(reopened, "3");
    await wait(750);
    const surface = f.locator("canvas.excalidraw__canvas.static").first();
    const offset = await surface.evaluate((el) => {
      const ctx = el.getContext("2d"),
        d = ctx.getImageData(430, 0, 1, el.height).data;
      const rows = [];
      for (let j = 0; j < d.length; j += 4)
        if (
          d[j] > 135 &&
          d[j] > d[j + 1] * 1.3 &&
          d[j + 1] > 50 &&
          d[j + 2] < 120
        )
          rows.push(j / 4);
      return rows;
    });
    const bb = await surface.boundingBox();
    console.log("borders", offset, bb);
    const x = 430,
      y = bb.y + offset.find((t) => t > 100) + 19;
    console.log("position", x, y, await canvas.boundingBox(), rect.x, rect.y);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 14, y + 62, { steps: 14 });
    await page.mouse.up();
    await wait(680);
    await page.screenshot({ path: dir + "moved.jpg" });
    const moved = await download("moved");
    const now = get(moved, "3");
    console.log("delta", now.x - target.x, now.y - target.y);
    assert(Math.abs(now.y - target.y - 62) < 3);
    for (const [key, end] of [
      ["arrow-2", "end"],
      ["arrow-3", "start"],
    ]) {
      const old = get(reopened, key),
        line = get(moved, key);
      assert.equal(line[end + "Binding"].elementId, target.id);
      const yOf = (e) => e.y + e.points.at(end === "end" ? -1 : 0)[1];
      assert(Math.abs(yOf(line) - yOf(old)) > 20);
    }
    await f.getByRole("button", { name: /^Undo/ }).first().click();
    await wait(640);
    const undone = await download("undone");
    for (const item of reopened.elements) {
      const other = undone.elements.find((e) => e.id === item.id);
      if (
        ["composer-pipeline-arrow-2", "composer-pipeline-arrow-3"].includes(
          item.id,
        )
      ) {
        for (const key of ["startBinding", "endBinding"])
          assert.deepEqual(other[key], item[key]);
        assert.equal(other.points.length, 2);
        const drift = Math.max(
          ...other.points.flatMap(([x, y], i) => [
            Math.abs(other.x + x - item.x - item.points[i][0]),
            Math.abs(other.y + y - item.y - item.points[i][1]),
          ]),
        );
        console.log("Undo endpoint shift in pixels", item.id, drift);
        assert(drift < 1);
        continue;
      }
      for (const key of [
        "x",
        "y",
        "width",
        "height",
        "points",
        "startBinding",
        "endBinding",
        "text",
        "fileId",
      ])
        assert.deepEqual(other[key], item[key], item.id + " " + key);
    }
    assert.deepEqual(undone.files, reopened.files);
    console.log("PASS bound move and undo");
    await page.context().setOffline(false);
    assert.deepEqual(await call("openDrawing", { previous: false }), before);
    console.log("PASS draft unchanged");
  } catch (e) {
    console.log(e.stack.slice(0, 470));
    if (page) await page.screenshot({ path: dir + "failure.jpg" });
    process.exitCode = 1;
  } finally {
    await b.close();
  }
})();
