// Use against the locally served release, with the same Playwright as creator-check.cjs.
const { chromium, webkit } = require(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
const assert = require("node:assert/strict");
const fs = require("node:fs");
const origin = process.env.SPIN_URL || "http://127.0.0.1:19476/spin-draw/";
if (new URL(origin).hostname !== "127.0.0.1")
  throw new Error("Use a local release.");
const evidence = process.env.SPIN_EVIDENCE;
const engine = process.argv.includes("--webkit") ? webkit : chromium;
const take = async (p, state) => {
  const { width } = p.viewportSize();
  const layout = await p.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    small: [
      ...document.querySelectorAll("a,summary,button,select,input,textarea"),
    ]
      .filter(
        (e) =>
          e.offsetHeight &&
          (e.offsetHeight < 44 || e.offsetWidth < 44) &&
          !e.closest("label.remember"),
      )
      .map((e) => e.outerHTML.slice(0, 70)),
  }));
  assert.deepEqual(
    layout,
    { width, small: [] },
    JSON.stringify({ state, width, layout }),
  );
  if (process.env.AXE_PATH && width === 390) {
    if (!(await p.evaluate(() => !!window.axe)))
      await p.addScriptTag({ path: process.env.AXE_PATH });
    const issues = await p.evaluate(async () =>
      (await window.axe.run()).violations.map((v) => [
        v.id,
        v.nodes.map((n) => n.target),
      ]),
    );
    assert.deepEqual(issues, [], state + " " + JSON.stringify(issues));
    console.log("axe", state, "passed");
  }
  if (evidence && [320, 390, 768, 1280].includes(width))
    await p.screenshot({
      path: evidence + "/" + engine.name() + "-" + width + "-" + state + ".png",
      fullPage: true,
    });
};
(async () => {
  const b = await engine.launch();
  try {
    // Exercise a disconnected frame with no storage or host browser bridge.
    // Installed Oyster handles the real saveFile request in the host checks.
    const framePage = await b.newPage({
      viewport: { width: 390, height: 844 },
    });
    framePage.setDefaultTimeout(6000);
    await framePage.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { value: undefined });
      Object.defineProperty(window, "sessionStorage", {
        get() {
          throw new DOMException("Unavailable", "SecurityError");
        },
      });
    });
    await framePage.setContent(
      '<iframe width="370" height="800" title="Test draw"></iframe>',
    );
    await framePage.locator("iframe").evaluate((frame, url) => {
      frame.src = url;
    }, origin);
    const frame = framePage.frameLocator("iframe");
    await frame.locator("#names").fill("Jo\nRiver\nSam");
    await frame.getByRole("button", { name: "Draw order" }).click();
    assert.equal(await frame.locator(".remember").count(), 0);
    assert.match(
      await frame.locator("#storage-note").innerText(),
      /Use Save draw/,
    );
    await frame.getByRole("button", { name: "Next", exact: true }).click();
    await frame.getByRole("button", { name: "Save draw" }).click();
    assert.match(
      await frame.locator('[role="status"]').innerText(),
      /Copy the ticket/,
    );
    assert.equal(
      JSON.parse(await frame.locator(".saved textarea").inputValue()).cursor,
      1,
    );
    await frame.getByRole("button", { name: "Copy ticket" }).click();
    const selection = await frame.locator(".saved textarea").evaluate(
      (e) => e.value.slice(e.selectionStart, e.selectionEnd),
    );
    assert.equal(JSON.parse(selection).cursor, 1);
    assert.match(await frame.locator(".saved").innerText(), /turn 2 of 3/);
    await frame.getByRole("button", { name: "Next", exact: true }).click();
    assert.equal(await frame.locator(".saved").count(), 0);
    await framePage.close();
    console.log(
      engine.name(),
      "disconnected frame and blocked tab storage passed",
    );
    for (const width of [390, 320, 360, 375, 430, 768, 1024, 1280]) {
      const p = await b.newPage({
        viewport: { width, height: width === 768 ? 390 : 844 },
        hasTouch: true,
        reducedMotion: "reduce",
      });
      p.setDefaultTimeout(5000);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      const button = (name) =>
        p.getByRole("button", { name, exact: true }).tap();
      const field = (selector) => p.locator(selector);
      const summary = (text) => p.locator("summary", { hasText: text }).tap();
      const current = () => field(".stage b").innerText();
      const names = () => field("ol bdi").allInnerTexts();
      const cues = () => field(".upcoming bdi").allInnerTexts();
      const upload = (text) =>
        field("input[type=file]").setInputFiles({
          name: "ticket.json",
          mimeType: "application/json",
          buffer: Buffer.from(text),
        });
      await p.goto(origin);
      await field("#names").waitFor();
      await take(p, "entry");
      await field("#names").fill("River\nriver");
      await button("Draw order");
      assert.match(await field("#error").innerText(), /initial/);
      assert.equal(
        await field("#names").evaluate((el) =>
          el.value.slice(el.selectionStart, el.selectionEnd),
        ),
        "river",
      );
      await upload("{}");
      await field("#error")
        .getByText(/Open a Spin Draw file/)
        .waitFor();
      assert.equal(await field("#names").inputValue(), "River\nriver");
      await button("Try five names");
      await summary("Stage settings");
      await button("Use open mic settings");
      await field("#names").press("Control+Enter");
      const before = await names();
      assert.equal(before.length, 5);
      assert.deepEqual(await cues(), before.slice(1, 3));
      await take(p, "running");
      await button("Present");
      await take(p, "stage");
      await p.keyboard.press("ArrowRight");
      assert.equal(await current(), before[1]);
      await p.keyboard.press("ArrowLeft");
      await button("Move to end");
      assert.equal(await current(), before[1]);
      await p.keyboard.press("Escape");
      await button("Undo");
      assert.deepEqual(await names(), before);
      await button("Redo");
      assert.equal(await current(), before[1]);
      await summary("Change line-up");
      await field("form input").fill(before[2]);
      await button("Add to order");
      assert.match(await field("form [role=alert]").innerText(), /initial/);
      await field("form input").fill("Alex");
      await field("form select").last().selectOption({ value: "1" });
      await take(p, "lineup");
      await button("Add to order");
      assert.deepEqual(await cues(), ["Alex", before[2]]);
      await button("Next");
      assert.equal(await current(), "Alex");
      await summary("Change line-up");
      await field("form select").first().selectOption({ value: "1" });
      await button("Withdraw");
      assert.equal(await current(), before[2]);
      await button("Undo");
      assert.equal(await current(), "Alex");
      await field(".remember").tap();
      await button("Next");
      const [dl] = await Promise.all([
        p.waitForEvent("download"),
        button("Save draw"),
      ]);
      const saved = fs.readFileSync(await dl.path(), "utf8");
      assert.equal(JSON.parse(saved).stage.ahead, 2);
      assert.equal(JSON.parse(saved).stage.title, "Thursday night");
      assert.equal(JSON.parse(saved).cursor, 2);
      await p.reload();
      await button("Resume last draw");
      assert.equal(await current(), before[2]);
      await button("Forget saved draw");
      await p.reload();
      await field("#names").waitFor();
      assert.equal(
        await p.getByRole("button", { name: "Resume last draw" }).count(),
        0,
      );
      await summary("Paste a saved draw");
      await field("details textarea").fill(saved);
      await button("Resume draw");
      assert.equal(await current(), before[2]);
      await button("Edit list");
      await button("Teams");
      await button("Draw teams");
      assert.equal(await field(".ticket section").count(), 2);
      await take(p, "teams");
      await button("Edit list");
      await upload(saved);
      assert.equal(await current(), before[2]);
      await p.getByRole("button", { name: /Go to turn 01 / }).tap();
      assert.equal(await current(), before[1]);
      await p.evaluate(
        () => (document.documentElement.style.fontSize = "200%"),
      );
      await take(p, "large");
      await button("Edit list");
      await field("#names").fill(
        ["W".repeat(56), "Z".repeat(56), "a", "b"].join("\n"),
      );
      await button("Draw order");
      await button("Present");
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
      assert.deepEqual(errors, []);
      console.log(engine.name(), width, "passed");
      await p.close();
    }
  } finally {
    await b.close();
  }
})();
