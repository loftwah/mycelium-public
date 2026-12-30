const { chromium, webkit } = require(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
const fs = require("fs"),
  assert = require("assert/strict"),
  path = require("path");
const engine = process.argv[2] || "chromium",
  reduced = process.argv[3] === "reduced",
  touch = engine === "webkit";
const loopback = "http://127.0.0.1:";
const host = loopback + (Number(process.env.PREVIEW_PORT) || 19476);
const original = loopback + (Number(process.env.ORIGINAL_PORT) || 19659);
const out = fs.mkdtempSync(
  path.join(process.env.EVIDENCE_DIR || require("os").tmpdir(), engine + "-"),
);
console.log(out);
async function open(b, installed) {
  const page = await b.newPage({
    viewport: { width: touch ? 390 : 1170, height: 840 },
    hasTouch: touch,
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const origin = installed ? host : original;
  page.on("request", (r) => {
    if (r.url().startsWith("http") && new URL(r.url()).origin !== origin)
      errors.push("off-origin");
  });
  if (installed)
    await page.addInitScript(() =>
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("Blocked", "SecurityError");
        },
      }),
    );
  await page.clock.install();
  await page.goto(installed ? host + "/dock-drop/" : original);
  assert.equal(new URL(page.url()).origin, origin);
  const p = page;
  const el = (k) => p.locator(k);
  await el("#drop").waitFor();
  await page.waitForTimeout(700);
  await p.evaluate(() => {
    window.observedResults = [];
    window.addEventListener("dock-drop:result", (e) =>
      window.observedResults.push(e.detail),
    );
    window.observedAudio = [];
    const create = AudioContext.prototype.createGain;
    AudioContext.prototype.createGain = function (...args) {
      const gain = create.apply(this, args);
      const meter = this.createAnalyser();
      gain.connect(meter);
      window.observedAudio.push(meter);
      return gain;
    };
  });
  return { page, p, el, errors, installed };
}
async function save(x, selector, file) {
  const wait = x.page.waitForEvent("download", { timeout: 14000 });
  await x.el(selector).click();
  const d = await wait;
  assert.equal(
    d.suggestedFilename(),
    selector === "#save-run" ? "dock-replay.json" : "dock-drop.json",
  );
  const loc = path.resolve(out, file);
  await d.saveAs(loc);
  return loc;
}
async function exportRoute(x, source) {
  const el = x.el;
  await el("#remix").click();
  if (source) {
    await el("#file").setInputFiles(source);
    await el("#error")
      .filter({ hasText: /Route loaded/ })
      .waitFor();
    assert.equal(await el("[name=title]").inputValue(), "Pier Eleven");
    await el("[name=credit]").fill("Harbour Club");
  } else {
    await el("[name=title]").fill("Pier Eleven");
    await el("[name=intro]").fill("Keep the night shift moving.");
    await el("[name=credit]").fill("Ferry Club");
    await el("[name=pace]").selectOption("swell");
    await el("[name=layout]").selectOption("ice");
    await el("[name=rescue]").selectOption("two");
  }
  const file = await save(
    x,
    "#export",
    source ? "return.json" : "original.json",
  );
  await el("#cancel").click();
  return file;
}
async function importRoute(x, file) {
  await x.el("#remix").click();
  await x.el("#file").setInputFiles(file);
  await x
    .el("#error")
    .filter({ hasText: /Route loaded/ })
    .waitFor();
  await x.el("#editor .main").click();
  assert.equal(await x.el("h1").textContent(), "Pier Eleven");
}
async function play(x) {
  const { page, p, el, errors } = x;
  const id = x.installed ? "installed" : "original";
  await page.bringToFront();
  await page.context().setOffline(true);
  await el("#audio").click();
  await page.waitForTimeout(75);
  const audio = await p.evaluate(() =>
    observedAudio.map((a) => {
      const samples = new Float32Array(a.fftSize);
      a.getFloatTimeDomainData(samples);
      return {
        state: a.context.state,
        peak: Math.max(...samples.map(Math.abs)),
      };
    }),
  );
  console.log(id, "audio", audio);
  assert.equal(await el("#audio").getAttribute("aria-pressed"), "true");
  const now = await p.evaluate(() => Date.now());
  await page.clock.pauseAt(new Date(Math.ceil((now + 600) / 16) * 16));
  const tick = (n) => page.clock.runFor(n);
  const results = [];
  const button = async (k) => {
    const box = await el(k).boundingBox();
    assert(box, k);
    const pt = [box.x + box.width / 2, box.y + box.height / 2];
    if (touch) await page.touchscreen.tap(...pt);
    else await page.mouse.click(...pt);
  };
  const drop = async () => {
    if (!touch) await page.keyboard.press("Space");
    else await button("#field canvas");
  };
  const pause = () => (touch ? button("#pause") : page.keyboard.press("p"));
  const resume = () => (touch ? button("#resume") : page.keyboard.press("p"));
  for (const [route, expected] of [
    ["custom", 30],
    ["sunset", 45],
    ["polar", 30],
  ]) {
    if (route !== "custom") await button("#" + route);
    await button("#drop");
    assert(await el("#hud").isVisible());
    let summary = [];
    for (const ms of [352, 656, 656, 16]) {
      if (ms === 352) {
        await tick(160);
        await pause();
        assert.equal(await el("#panel h2").textContent(), "Paused");
        const before = await el("#summary").textContent();
        await tick(1280);
        assert.equal(await el("#summary").textContent(), before);
        await resume();
        await tick(ms - 160);
      } else await tick(ms);
      await drop();
      await tick((reduced ? 0 : 160) + (ms === 16 ? 528 : 112));
      summary.push([
        await el("#count").textContent(),
        await el("#other").textContent(),
      ]);
    }
    console.log(id, route, summary, await el("#summary").textContent());
    assert(await el("#panel").isVisible());
    assert((await el("#summary").textContent()).includes(expected + " points"));
    const result = await p.evaluate(() => observedResults.at(-1));
    assert.equal(result.points, expected);
    assert.equal(result.height, 3);
    results.push({ route, summary, result });
    await page.screenshot({ path: out + "/" + id + "-" + route + ".png" });
    if (x.installed) {
      await button("#review");
      assert.match(
        await el("#run-score").textContent(),
        new RegExp("^" + expected + " pts · 3 loads"),
      );
      assert.match(await el("#drop-index").textContent(), /^Drop 4 of 4/);
      await button("#prev-step");
      assert.match(await el("#drop-index").textContent(), /^Drop 3 of 4/);
      await page.screenshot({
        path: out + "/" + id + "-review-" + route + ".png",
      });
      await button("#close-runs");
    }
    await button("#menu");
    assert(
      (await el("#best").innerText()).includes(
        "Best " + (route === "polar" ? 3 : expected),
      ),
    );
    console.log(id, "best", await el("#best").innerText());
  }
  assert.deepEqual(errors, []);
  return results;
}
(async () => {
  const b = await { chromium, webkit }[engine].launch();
  try {
    const originalPage = await open(b, false);
    const first = await exportRoute(originalPage);
    const app = await open(b, true);
    const second = await exportRoute(app, first);
    const spec = (f) => JSON.parse(fs.readFileSync(f));
    const config = spec(first);
    config.settings.credit = "Harbour Club";
    assert.deepEqual(config, spec(second));
    console.log("route exchanged");
    await importRoute(app, second);
    const a = await play(app);
    await app.page.clock.resume();
    await app.page.context().setOffline(false);
    await app.el("#best").click();
    const file = await save(app, "#save-run", "replay.json");
    const run = spec(file);
    console.log(run.seconds);
    assert.equal(run.seconds.length, 4);
    await app.page.close();
    const fresh = await open(b, true);
    const { el } = fresh;
    await el("#best").click();
    await el("#run-file").setInputFiles(file);
    await el("#review-message")
      .filter({ hasText: /Replay opened/ })
      .waitFor();
    assert.match(await el("#run-score").textContent(), /^30 pts · 3 loads/);
    await el("#run-file").setInputFiles({
      name: "fake.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ ...run, points: 999 })),
    });
    await el("#review-message")
      .filter({ hasText: /complete Dock Drop/ })
      .waitFor();
    await el("#play-run").click();
    assert.match(await el("#count").innerText(), /^0/);
    await el("#pause").click();
    await el("#menu").click();
    assert.match(await el("#best").innerText(), /Best 0/);
    assert.deepEqual(fresh.errors, []);
    await fresh.page.close();
    await originalPage.page.bringToFront();
    await importRoute(originalPage, second);
    const o = await play(originalPage);
    assert.deepEqual(a, o);
    fs.writeFileSync(out + "/results.json", JSON.stringify(a, null, 2));
    console.log("Three identical results");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
