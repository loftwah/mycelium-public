module.exports = async function annotate({ page, f, fixture, shot, go }) {
  const assert = require("node:assert/strict");
  const loc = (s) => f.locator(s),
    click = (s) => loc(s).click(),
    tool = (t) => click('button[data-tool="' + t + '"]');
  const count = () => loc("#additions [data-object]").count();
  const dots = async (x, y) => {
    const scale = await loc("#page").evaluate((p, y) => {
      const w = document.querySelector("#workspace"),
        s =
          p.getBoundingClientRect().width /
          document.querySelector("#additions").viewBox.baseVal.width;
      w.scrollTop +=
        p.getBoundingClientRect().top +
        y * s -
        w.getBoundingClientRect().top -
        w.clientHeight / 2;
      return s;
    }, y);
    await page.waitForTimeout(100);
    const box = await loc("#page").boundingBox();
    return (dx, dy) => [box.x + dx * scale, box.y + dy * scale];
  };
  const tap = async (x, y) => page.mouse.click(...(await dots(x, y))(x, y));
  const stroke = async (points, t = "pen") => {
    await tool(t);
    const project = await dots(...points[0]);
    await page.mouse.move(...project(...points[0]));
    await page.mouse.down();
    for (const p of points.slice(1))
      await page.mouse.move(...project(...p), { steps: 8 });
    await page.mouse.up();
  };
  const text = async (x, y, str) => {
    await tool("text");
    await tap(x, y);
    await loc("#text-content").fill(str);
    await click("#finish-text");
  };
  const center = async (selector, x, y) => {
    const c = await loc("#additions " + selector).evaluate((e) => {
      const b = e.getBBox();
      return [b.x + b.width / 2, b.y + b.height / 2];
    });
    assert(Math.hypot(c[0] - x, c[1] - y) < 2, JSON.stringify(c));
  };
  await click("#fit");
  await page.waitForTimeout(400);
  await stroke([
    [60, 500],
    [110, 486],
    [155, 500],
    [210, 483],
  ]);
  await stroke([
    [60, 530],
    [100, 520],
    [150, 530],
  ]);
  assert.equal(await count(), 2);
  await tool("eraser");
  await tap(100, 520);
  assert.equal(await count(), 1);
  await click("#undo:visible, #undo-mobile:visible");
  assert.equal(await count(), 2);
  await click("#redo:visible, #redo-mobile:visible");
  assert.equal(await count(), 1);
  await stroke(
    [
      [330, 518],
      [400, 518],
      [520, 518],
    ],
    "highlight",
  );
  await text(60, 380, "Fictional note, corrected.");
  await tool("tick");
  await tap(347.5, 395.4);
  await center('[data-kind="tick"] polyline', 347.5, 395.4);
  console.log("PASS erase, undo, redo, highlight, text and tick");
  await click("#signature");
  await loc("#signature-file").setInputFiles(
    fixture + "demo-signature-transparent.png",
  );
  await loc("#page[data-tool=image]").waitFor({ timeout: 5000 });
  await tap(150, 640);
  const grip = loc("#additions .handle");
  await grip.scrollIntoViewIfNeeded();
  const box = await grip.boundingBox(),
    x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 45, y + 15, { steps: 6 });
  await page.mouse.up();
  assert.equal(await count(), 5);
  await shot("-mixed");
  console.log("PASS transparent fictional signature and resize");
  await go(2);
  for (const [x, y] of [
    [337, 143],
    [337, 428],
    [337, 695],
  ]) {
    await stroke([
      [x - 14, y - 14],
      [x + 14, y + 14],
    ]);
    await stroke([
      [x + 14, y - 14],
      [x - 14, y + 14],
    ]);
    await text(x - 50, y + 25, "Rotation target");
  }
  assert.equal(await count(), 9);
  await click("#zoom-in");
  await page.waitForTimeout(350);
  await click("#zoom-out");
  await page.waitForTimeout(400);
  await shot("-rotated");
  await go(3);
  await text(85, 164, "Alex Example");
  await tool("tick");
  await tap(222, 341);
  await center('[data-kind="tick"] polyline', 222, 341);
  await stroke(
    [
      [280, 288],
      [304, 312],
    ],
    "circle",
  );
  await center('[data-kind="circle"] circle', 292, 300);
  await stroke([
    [56, 421],
    [65, 428],
    [78, 412],
  ]);
  assert.equal(await count(), 4);
  await shot("-scan");
  console.log("PASS rotated page, zoom, scan and target centers");
};
