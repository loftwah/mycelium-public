const fs = require("node:fs"),
  assert = require("node:assert/strict");
const fixture = require("node:path").join(__dirname, "Four-bars.json");
module.exports = async function exercise({
  page,
  frame,
  releaseId: rid,
  output: out,
}) {
  let f = frame;
  assert(f.url().includes("/ui/maestro-spin/" + rid + "/"));
  page.setDefaultTimeout(30000);
  const shot = (tag) =>
    page.screenshot({ path: out + "-" + tag + ".jpg", quality: 92 });
  const root = f.locator("#sp16"),
    l = (sel) => root.locator(sel).first(),
    act = (a) => l('[data-do="' + a + '"]').click(),
    tab = (t) => l('[data-view="' + t + '"]').click();
  const save = async (a, name) => {
    const [d] = await Promise.all([
      page.waitForEvent("download", { timeout: 35000 }),
      act(a),
    ]);
    await d.saveAs(out + "-" + name);
    return fs.readFileSync(out + "-" + name);
  };
  page.on("console", (m) => {
    if (m.type() === "error")
      console.log(
        "Browser reported a console error. Inspect the local browser before accepting.",
      );
  });
  const misses = [],
    sounds = [];
  page.on("response", (r) => {
    const url = new URL(r.url());
    if (r.status() >= 400)
      misses.push([r.status(), url.pathname.split("/").pop()]);
    if (url.pathname.endsWith(".mp3") && r.ok())
      sounds.push(url.pathname.split("/").pop());
  });
  await f.evaluate(() => {
    window.strikes = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.strikes++;
      return start.apply(this, args);
    };
  });
  await f.locator("[data-open-deck]").first().click();
  await f.waitForSelector("#sp16[open]");
  await page.waitForTimeout(450);
  await shot("open");
  console.log(
    "kits",
    await root.locator("#sp-kit option").count(),
    "session",
    await root.getAttribute("data-session-only"),
  );
  assert.equal(await root.locator("#sp-kit option").count(), 56);
  await tab("skins");
  await l("#sp-finish").selectOption({ index: 7 });
  await page.waitForTimeout(400);
  await shot("skin");
  await tab("beats");
  assert(await l("#sp-session-warning").isVisible());
  await l("#sp-name").fill("Night Train");
  await act("save");
  await root.locator("#sp-saved option").first().waitFor({ state: "attached" });
  assert.equal(await l("#sp-saved").inputValue(), "Night Train");
  await act("load");
  await tab("pads");
  await page.waitForTimeout(400);
  const before = await f.evaluate(() => window.strikes);
  for (const key of "zxcvasdfqwer1234") await page.keyboard.press(key);
  const hits = await f.evaluate(() => window.strikes);
  console.log(
    page.context().browser().browserType().name(),
    "pad strikes",
    hits - before,
  );
  assert.equal(hits - before, 16);
  await act("cut");
  await act("layer");
  await l("#sp-length").selectOption({ value: "2" });
  await act("record");
  await page.keyboard.press("z");
  await page.waitForTimeout(330);
  await page.keyboard.press("x");
  await act("overdub");
  await page.keyboard.press("c");
  await act("stop");
  await act("undo");
  await act("redo");
  await act("copy");
  await act("p1");
  await l("#sp-song").fill("AB");
  await act("chain");
  await tab("fx");
  await l("[data-fx=filter]").click();
  await l("#sp-xy").click();
  await act("clean");
  await tab("spin");
  await l("#sp-spin").selectOption({ value: "Groove" });
  await act("roll");
  await act("reject");
  console.log("PASS record, overdub, undo, redo, chain, fx and spin");
  await tab("beats");
  await l("#sp-import").setInputFiles(fixture);
  await page.waitForTimeout(850);
  await shot("project");
  const project = JSON.parse(await save("json", "saved.json"));
  const original = JSON.parse(fs.readFileSync(fixture));
  assert.equal(project.bpm, 92);
  assert.deepEqual(project, original);
  console.log("PASS imported 92 BPM");
  const midi = await save("mid", "four.mid");
  assert.equal(midi.toString("ascii", 0, 4), "MThd");
  assert(midi.equals(fs.readFileSync(fixture.replace(".json", ".mid"))));
  console.log("PASS matched reference MIDI", midi.length);
  const wav = await save("wav", "four.wav");
  assert.equal(wav.toString("ascii", 0, 4), "RIFF");
  assert(wav.subarray(44).some((v) => v !== 0));
  console.log("PASS WAV", wav.length);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await tab("pads");
  await shot("phone");
  console.log(
    "phone width",
    await root.evaluate((el) => [el.clientWidth, el.scrollWidth]),
  );
  await act("board");
  await f.waitForSelector("[data-deck][open]");
  console.log(
    "Banks",
    await f.locator("[data-deck] [data-bank-picker] option").count(),
  );
  const k = f.locator("[data-deck] [data-key]").first();
  await f
    .locator("[data-deck] [data-bank-picker]")
    .selectOption({ label: "Jazz Club" });
  await page.waitForTimeout(500);
  const start = await f.evaluate(() => window.strikes);
  await k.click();
  await page.waitForTimeout(2500);
  await shot("deck");
  console.log("Sample hits", sounds.slice(0, 6), sounds.length);
  assert(sounds.some((x) => x.startsWith("jazz-club-")));
  assert((await f.evaluate(() => window.strikes)) > start);
  assert.deepEqual(misses, []);
  console.log("PASS sampled quick pads");
  await f.locator("[data-deck] [data-studio=beats]").click();
  await f.waitForSelector("#sp16[open]");
  assert.equal(await l("#sp-saved").inputValue(), "Night Train");
  await page.setViewportSize({ width: 1300, height: 950 });
  await page.reload();
  for (let n = 0; n < 250; n++) {
    f = page
      .frames()
      .find((q) => q.url().includes("/ui/maestro-spin/" + rid + "/"));
    if (f) break;
    await page.waitForTimeout(180);
  }
  await f.locator("[data-open-deck]").first().click();
  await f.waitForSelector("#sp16[open]");
  await f.locator("#sp16 [data-view=beats]").first().click();
  await page.waitForTimeout(600);
  assert.equal(await f.locator("#sp-saved option").count(), 0);
  await f.locator("#sp-import").setInputFiles(out + "-saved.json");
  await page.waitForTimeout(850);
  const [d] = await Promise.all([
    page.waitForEvent("download"),
    f.locator("#sp16 [data-do=json]").click(),
  ]);
  assert.deepEqual(JSON.parse(fs.readFileSync(await d.path())), original);
  console.log("PASS export resumed after fresh page; no tab copies retained");

  assert.deepEqual(misses, []);
};
