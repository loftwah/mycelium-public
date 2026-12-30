const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  { join } = require("node:path");
module.exports = async function transfer({
  page,
  frame: f,
  releaseId,
  output: prefix,
}) {
  assert(f.url().includes("/ui/maestro-spin/" + releaseId + "/"));
  const l = (s) => f.locator("#sp16 " + s).first(),
    tab = (t) => l("[data-view=" + t + "]").click(),
    act = (t) => l("[data-do=" + t + "]").click();
  page.on("console", (m) => {
    if (/allow-modals|confirm\(/i.test(m.text())) console.log("modal rejected");
  });
  let accepted = false,
    dialogs = 0;
  const answer = async (d) => {
    dialogs++;
    if (
      accepted &&
      d.type() === "confirm" &&
      d.message().startsWith("Export audible notes only?")
    )
      await d.accept();
    else await d.dismiss();
  };
  page.on("dialog", answer);
  const save = async (t) => {
    await tab("beats");
    const [d] = await Promise.all([page.waitForEvent("download"), act(t)]);
    return JSON.parse(fs.readFileSync(await d.path()));
  };
  await f.locator("[data-open-deck]").first().click();
  await f.waitForSelector("#sp16[open]");
  await l("#sp-kit").selectOption({ index: 4 });
  await page.waitForTimeout(450);
  await tab("midi");
  await l("#sp-smf").setInputFiles(join(__dirname, "Four-bars.mid"));
  await l("#sp-commitBeat:enabled").waitFor({
    state: "attached",
    timeout: 7000,
  });
  assert.match(
    await l("#sp-report").innerText(),
    /^48 notes · 4 bars · 92 BPM · 0 skipped or overlapping/,
  );
  await page.screenshot({ path: prefix + "preview.jpg" });
  console.log("PASS preview 48 notes, 4 bars, 92 BPM, no skips");
  const orig = await save("json");
  await tab("midi");
  await l("#sp-commitBeat").click();
  await page.waitForTimeout(600);
  const after = await save("json");
  assert.equal(after.bpm, 92);
  assert.deepEqual(after.pads, orig.pads);
  assert.equal(after.patterns[after.pattern].length, 64);
  assert.equal(
    after.patterns[after.pattern].hits.reduce((n, h) => n + h.repeat, 0),
    48,
  );
  await act("undo");
  await page.waitForTimeout(500);
  assert.deepEqual(await save("json"), orig);
  console.log("PASS undo");
  await act("redo");
  await page.waitForTimeout(500);
  assert.deepEqual(await save("json"), after);
  await tab("midi");
  await l("#sp-smf").setInputFiles({
    name: "bad.mid",
    mimeType: "audio/midi",
    buffer: Buffer.from("MThd"),
  });
  await page.waitForTimeout(450);
  assert(await l("#sp-commitBeat").isDisabled());
  assert.deepEqual(await save("json"), after);
  console.log("PASS redo and rejected invalid MIDI");
  await tab("midi");
  await l("#sp-mpBeat").click();
  await page.waitForTimeout(500);
  assert.equal(dialogs, 1);
  accepted = true;
  const [notes] = await Promise.all([
    page.waitForEvent("download", { timeout: 10000 }),
    l("#sp-mpBeat").click(),
  ]);
  accepted = false;
  page.off("dialog", answer);
  assert.equal(dialogs, 2);
  const mp = JSON.parse(fs.readFileSync(await notes.path()));
  assert.equal(mp.bpm, 92);
  assert.equal(mp.list[0].bars, 4);
  assert.equal(mp.list[0].tracks[0].notes.length, 48);
  await notes.saveAs(prefix + "MP-16.json");
  await l("#sp-smf").setInputFiles(prefix + "MP-16.json");
  await l("#sp-commitBeat:enabled").waitFor({ state: "attached" });
  assert(await l("#sp-fileMap").isDisabled());
  console.log("MP preview", await l("#sp-report").innerText());
  await page.screenshot({ path: prefix + "mp.jpg" });
  await l("#sp-commitBeat").click();
  await page.waitForTimeout(500);
  const imported = await save("json");
  assert.equal(imported.bpm, 92);
  assert.deepEqual(imported.pads, after.pads);
  assert.equal(
    imported.patterns[imported.pattern].hits.reduce((n, h) => n + h.repeat, 0),
    48,
  );
  console.log("PASS MP-16 notes export, reimport and replace");
  await tab("beats");
  await l("#sp-name").fill("Night Train");
  await act("storeKit");
  await page.waitForTimeout(500);
  assert.equal(await l("#sp-personal").inputValue(), "Night Train");
  const kit = await save("portable");
  assert.equal(kit.kitOnly, true);
  assert.deepEqual(kit.project.pads, after.pads);
  await l("#sp-import").setInputFiles(join(__dirname, "Four-bars.json"));
  await page.waitForTimeout(850);
  const project = await save("json");
  assert.notDeepEqual(project.pads, after.pads);
  await act("useKit");
  await page.waitForTimeout(750);
  const restored = await save("json");
  assert.deepEqual(restored.patterns, project.patterns);
  assert.deepEqual(restored.pads, after.pads);
  console.log("PASS named kit, portable export, retained pattern");

  await act("undo");
  await page.waitForTimeout(600);
  assert.deepEqual(await save("json"), project);
  await l("#sp-import").setInputFiles({
    name: "sounds.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(kit)),
  });
  await page.waitForTimeout(900);
  assert.deepEqual(await save("json"), restored);
  console.log(
    "PASS Kit file import reproduces named kit and preserves Four Bars",
  );
  await page.screenshot({ path: prefix + "restored.jpg" });
};
