const assert = require("node:assert/strict");
module.exports = async function backing({
  page,
  frame: f,
  releaseId,
  output: prefix,
  wav,
}) {
  assert(f.url().includes("/ui/maestro-spin/" + releaseId + "/"));
  const l = (s) => f.locator("#sp16 " + s).first(),
    click = (s) => l(s).click();
  await f.locator("[data-open-deck]").first().click();
  await f.waitForSelector("#sp16[open]");
  await click("[data-view=jam]");
  await click("#jam-local summary");
  const player = l("#jam-local audio"),
    load = l("#jam-local input[type=file]");
  await load.setInputFiles(wav);
  await l("#jam-wave").waitFor({ timeout: 12000 });
  assert(
    await player.evaluate(
      (x) => x.duration > 10 && x.duration < 11 && x.src.startsWith("blob:"),
    ),
  );
  assert.equal(await l("#jam-bpm").inputValue(), "92");
  console.log("PASS loaded local WAV", await l("#jam-estimate").textContent());
  const wave = l("#jam-wave");
  await wave.scrollIntoViewIfNeeded();
  const box = await wave.boundingBox();
  const seek = async (fraction) => {
    await wave.click({ position: { x: box.width * fraction, y: 12 } });
    await page.waitForTimeout(300);
  };
  await seek(0.2);
  await click("#jam-in");
  await seek(0.65);
  await click("#jam-out");
  await click("#jam-cue");
  await page.waitForTimeout(300);
  const position = () => player.evaluate((x) => x.currentTime);
  const at = await position();
  assert(at > 1.9 && at < 2.3);
  await click("#jam-ahead");
  await page.waitForTimeout(200);
  assert(Math.abs((await position()) - at - 0.02) < 0.005);
  await click("#jam-back");
  await page.waitForTimeout(200);
  assert(Math.abs((await position()) - at) < 0.005);
  await l("#jam-loop").check();
  await l("#jam-speed").selectOption(".75");
  await l("#jam-bpm").fill("92");
  await click("#jam-set");
  assert.equal(await player.evaluate((x) => x.playbackRate), 0.75);
  assert.equal(await l("[data-var=bpm]").inputValue(), "69");
  await page.screenshot({ path: prefix + "backing.jpg" });
  await player.evaluate((x) => x.play());
  await page.waitForTimeout(750);
  assert((await position()) > at + 0.25);
  await click("[data-do=panic]");
  assert(await player.evaluate((x) => x.paused));
  await click("#jam-reset");
  await click("#jam-clear");
  assert(await player.evaluate((x) => !x.getAttribute("src")));
  console.log("PASS in/out, cue, nudges, speed, playback, panic, unload");
};
