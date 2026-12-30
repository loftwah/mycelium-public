import { chromium, webkit, open, installations } from "./trial-host.mjs";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
const lib = resolve(process.argv[2], "src/lib");
const { spinPresetById } = await import(resolve(lib, "spin-presets.mjs"));
const { readSpinExample, spinExamples } = await import(
  resolve(lib, "spin-examples.mjs")
);
const slug = "maestro-spin";
const app = (await installations()).find((r) => r.installationId === slug);
const pin = JSON.parse(
  readFileSync(new URL("recovery.json", import.meta.url)),
).Spin;
assert.equal(app.appId, pin.appId);
assert.equal(
  app.release.artifact.artifactDigest,
  process.argv[3]
    ? JSON.parse(readFileSync(process.argv[3])).releaseDigest
    : pin.digest,
);
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    const { page, f } = await open(
      b,
      slug,
      app.release.releaseId,
      engine === webkit,
    );
    if (engine === webkit)
      await page.setViewportSize({ width: 390, height: 844 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const route = f.url();
    const all = f.locator(".spin-directory a[href*='preset=']");
    await all.first().waitFor({ state: "attached" });
    const ids = await all.evaluateAll((list) =>
      list.map((a) => new URL(a.href).searchParams.get("preset")),
    );
    assert.deepEqual(
      [...ids].sort(),
      Object.values(spinPresetById)
        .filter((p) => p.entries.length)
        .map((p) => p.id)
        .sort(),
    );
    async function activate(a) {
      await a.evaluate((el) => {
        for (let p = el.parentElement; p; p = p.parentElement)
          if (p.tagName === "DETAILS") p.open = true;
      });
      if (engine === webkit) await a.tap();
      else await a.click();
    }
    const state = () =>
      f.evaluate(() => ({
        question: document.querySelector("[name=question]").value,
        entries: [...document.querySelectorAll("[data-control=label]")].map(
          (el) => el.value,
        ),
        bestOf: Number(document.querySelector("[name=bestOf]").value),
        display: document.querySelector("[data-spin]").dataset.display,
      }));
    await activate(f.locator(".spin-directory a[href*='play=spark']"));
    assert.equal((await state()).display, "slots");
    assert.equal(
      await f.locator("[data-game-spark]").getAttribute("aria-pressed"),
      "true",
    );
    for (const [i, id] of ids.entries()) {
      const a = all.nth(i);
      if (i === 0) await activate(a);
      else await a.evaluate((el) => el.click());
      const p = spinPresetById[id];
      assert.deepEqual(
        await state(),
        {
          question: p.question,
          entries: p.entries,
          bestOf: 1,
          display: "wheel",
        },
        id,
      );
      const index = f.locator("[data-preset-index]");
      assert.deepEqual(
        await index.locator("li").allTextContents(),
        p.entries,
        id,
      );
      assert.equal(await index.isVisible(), true, id);
    }
    console.log(
      engine.name(),
      ids.length,
      "directory entries and Triple spark",
    );
    for (const key of Object.keys(spinExamples)) {
      const a = f.locator('[data-example-link][href*="example=' + key + '"]');
      const expected = await readSpinExample(key);
      await activate(a);
      await f.waitForFunction(
        (key) =>
          document.querySelector("[data-spin]").dataset.spinExample === key,
        key,
        { timeout: 2200 },
      );
      const result = await f.locator("[data-result]").textContent();
      assert(
        result.includes(expected.config.entries[expected.winner]),
        key + " " + result,
      );
      assert(await f.locator("[data-stage-replay]").isVisible(), key);
      const replay = f.locator("[data-stage-replay]");
      await activate(replay);
      await f.locator("[data-stage-replay]:enabled").waitFor();
      assert.equal(await f.locator("[data-result]").textContent(), result);
      assert.equal(new URL(f.url()).pathname, new URL(route).pathname);
      console.log(engine.name(), key, result);
    }
    await activate(all.first());
    assert.equal((await state()).question, spinPresetById[ids[0]].question);
    await f.waitForFunction(
      (id) => new URL(location.href).searchParams.get("preset") === id,
      ids[0],
      { timeout: 2500 },
    );
    await f
      .locator("select[name=bestOf]")
      .selectOption({ value: "3" }, { force: true });
    await activate(f.locator("[data-spin-now]"));
    await f.locator("#checkpoint:enabled").waitFor();
    const commitment = await f.locator("[data-commitment]").textContent();
    assert(commitment.trim());
    for (const link of [
      all.nth(3),
      f.locator("[data-example-link]").first(),
      f.locator(".spin-directory a[href*='play=spark']"),
    ]) {
      await activate(link);
      assert.equal(
        await f.locator("[data-commitment]").textContent(),
        commitment,
      );
      assert.match(
        await f.locator("[data-error]").textContent(),
        /Finish or abandon/,
      );
      assert(await f.locator("[data-draw]").isVisible());
    }
    console.log(engine.name(), "open draw retained");
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
