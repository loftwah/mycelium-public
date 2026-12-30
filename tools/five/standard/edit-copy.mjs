import { chromium, webkit, open, installations } from "./trial-host.mjs";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
const lib = resolve(process.argv[2], "src/lib");
const { packLink, readPack } = await import(
  resolve(lib, "spin-pack-links.mjs")
);
const { spinPresetById } = await import(resolve(lib, "spin-presets.mjs"));
const { packQuestions } = await import(resolve(lib, "spin-questions.mjs"));
const packs = Object.values(spinPresetById).filter((p) => p.entries.length);
assert.equal(packs.length, 287);
const slug = "maestro-spin";
const app = (await installations()).find((r) => r.installationId === slug);
const pin = JSON.parse(
  readFileSync(new URL("recovery.json", import.meta.url)),
).Spin;
assert.equal(app.appId, pin.appId);
assert.equal(app.release.artifact.artifactDigest, pin.digest);
const id = app.release.releaseId;
const original = {
  question: "Where next? Café & art",
  entries: ["One", "Two", "Three"],
  bestOf: 3,
};
const cases = [
  [original, "custom", false],
  [{ ...original, bestOf: 0 }, "game", true],
  [
    readPack(new URL("https://spin.loftwah.com/?preset=weekend")),
    "weekend",
    false,
  ],
];
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    const touch = engine === webkit;
    const { page, f } = await open(b, slug, id, touch);
    if (touch) await page.setViewportSize({ width: 390, height: 844 });
    const l = (k) => f.locator("[data-" + k + "]");
    const press = (el) => (touch ? el.tap() : el.click());
    await press(l("edit-choices"));
    const details = l("draft-save").locator("xpath=ancestor::details[1]");
    if (!(await details.evaluate((e) => e.open)))
      await press(details.locator(":scope > summary"));
    const review = async (url) => {
      await l("invite-url").fill(url);
      await press(l("invite-check"));
    };
    const state = () =>
      f.evaluate(() => ({
        question: document.querySelector("[name=question]").value,
        entries: [...document.querySelectorAll("[data-control=label]")].map(
          (x) => x.value,
        ),
        bestOf: Number(document.querySelector("[name=bestOf]").value),
        display: document.querySelector("[data-spin]").dataset.display,
      }));
    const start = await state();
    // Use the actual editor controls for every invitation. The separate cases
    // below exercise pointer and touch activation, applying, and undo.
    const links = [];
    for (const p of packs) {
      const questions = new Set([
        p.question,
        ...Object.values(packQuestions(p.id)),
      ]);
      for (const question of questions) {
        const u = new URL(
          packLink(
            { question, entries: p.entries, bestOf: 1 },
            p.id,
            links.length % 2 === 1,
          ),
        );
        const expected = readPack(u);
        assert(expected, p.id);
        assert.equal(expected.question, question, p.id);
        u.hash = u.hash ? u.hash + "&edit=1" : "edit=1";
        links.push({ url: u.href, expected });
      }
    }
    for (let offset = 0; offset < links.length; offset += 50) {
      const result = await f.evaluate(
        (rows) => {
          const el = (k) => document.querySelector("[data-" + k + "]");
          const view = el("draft-review");
          for (const { url, expected } of rows) {
            el("invite-url").value = url;
            el("invite-url").dispatchEvent(
              new Event("input", { bubbles: true }),
            );
            el("invite-check").click();
            const entries = [...view.querySelectorAll("ol li")].map(
              (e) => e.textContent,
            );
            if (
              view.hidden ||
              view.querySelector("strong").textContent !== expected.question ||
              JSON.stringify(entries) !== JSON.stringify(expected.entries)
            )
              return {
                url,
                note: el("draft-note").textContent,
                entries: entries.length,
              };
            el("draft-cancel").click();
          }
          return null;
        },
        links.slice(offset, offset + 50),
      );
      assert.equal(result, null, JSON.stringify(result));
    }
    assert.deepEqual(await state(), start);
    console.log(
      "PASS",
      engine.name(),
      packs.length,
      "presets",
      links.length,
      "invitations",
    );
    for (const [config, key, slots] of cases) {
      const url = new URL(packLink(config, key, slots));
      url.hash = url.hash ? url.hash + "&edit=1" : "edit=1";
      await review(url.href);
      assert(
        await l("draft-review").isVisible(),
        id + " " + (await l("draft-note").innerText()),
      );
      assert.deepEqual(await state(), start);
      await press(l("draft-cancel"));
      assert.deepEqual(await state(), start);
      await review(url.href);
      await press(l("draft-apply"));
      assert.deepEqual(await state(), {
        question: config.question,
        entries: config.entries,
        bestOf: config.bestOf,
        display: slots ? "slots" : "wheel",
      });
      assert(await l("wheel-editor").isVisible());
      await press(l("draft-back"));
      assert.deepEqual(await state(), start);
      for (const bad of [
        url.href + "&edit=1",
        url.href.replace("edit=1", "edit=0"),
        url.href.replace("edit=1", "edit=true"),
        url.href + "&unrelated=1",
      ]) {
        await review(bad);
        assert(!(await l("draft-review").isVisible()));
        assert.deepEqual(await state(), start);
      }
      console.log("PASS", engine.name(), id, key, slots, config.entries.length);
    }
    const ids = ["cloudflare-cost-audit-cover", "bogan-hustler-game-cover"];
    const board = await f.evaluate(
      (ids) => window.makeMaestroBoard(ids, true),
      ids,
    );
    const url = new URL(board.spinUrl);
    url.searchParams.set("theme", "reef");
    url.searchParams.set("play", "quick");
    url.hash += "&edit=1";
    const invalid = new URL(url);
    invalid.searchParams.set("board", ids.slice().reverse().join(","));
    await review(invalid.href);
    assert(!(await l("draft-review").isVisible()));
    assert.deepEqual(await state(), start);
    await review(url.href);
    await l("draft-apply").waitFor();
    for (const [i, p] of board.pieces.entries()) {
      const row = l("draft-review").locator("li").nth(i);
      const info = await row.innerText();
      assert(
        info.includes(p.title) &&
          info.includes(p.id) &&
          info.includes(p.credit),
      );
      assert(await row.locator("img").evaluate((img) => img.naturalWidth > 0));
    }
    await press(l("draft-apply"));
    assert.deepEqual((await state()).entries, board.entries);
    await press(l("editor-done"));
    assert.equal(await l("spin").getAttribute("data-display"), "slots");
    assert.equal(await l("spin").getAttribute("data-skin"), "reef");
    assert.equal(await l("game-skip").getAttribute("aria-pressed"), "true");
    assert.deepEqual(
      await l("board-piece").evaluateAll((es) =>
        es.map((e) => e.href.split("/").pop()),
      ),
      ids,
    );
    console.log("PASS", engine.name(), "ordered artwork, theme and quick play");
  } finally {
    await b.close();
  }
}
