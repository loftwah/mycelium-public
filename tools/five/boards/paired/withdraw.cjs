// Fictional PNG on an isolated, disposable Oyster. No public or Team traffic.
const { chromium, webkit } = require("playwright");
const fs = require("node:fs"),
  assert = require("node:assert/strict");
const rid = JSON.parse(fs.readFileSync(process.argv[2])).active;
const probe = process.argv[3] === "before";
const host = require(process.env.SHARE_HOST);
async function run(engine) {
  const b = await engine.launch();
  const label = "Withdrawal check " + crypto.randomUUID().slice(0, 8);
  let owner;
  try {
    let baseline;
    async function fresh() {
      const { page, f } = await host.open(b, rid);
      assert.equal(new URL(page.url()).origin, "http://127.0.0.1:19625");
      page.setDefaultTimeout(9000);
      await f.waitForFunction(
        () => typeof window.receiveShareBoard === "function",
      );
      const press = (s) => f.locator(s).press("Enter");
      await f.evaluate(() => window.shareArchiveReady);
      const opened = await f
        .locator(".gallery-grid [data-artwork-open]")
        .evaluateAll((links) =>
          links.map((a) => [
            a.closest("article").id,
            a.querySelector("h2").textContent.trim(),
          ]),
        );
      if (!baseline) {
        assert.equal(opened.length, 24);
        baseline = opened;
      } else {
        assert.deepEqual(opened, baseline);
        console.log(
          engine.name(),
          "PASS fresh window keeps all 24 opening pieces during private upload",
        );
      }
      await press("#see-library");
      await f.waitForFunction(
        () => !document.querySelector(".local-browser").inert,
      );
      const card = f.locator("[data-artwork-open]").filter({ hasText: label });
      const view = async () => {
        await card.press("Enter");
        await f.locator("#download-image:enabled").waitFor();
      };
      const hide = async (hidden) =>
        f.evaluate((hidden) => {
          Object.defineProperty(document, "hidden", {
            configurable: true,
            value: hidden,
          });
          document.dispatchEvent(new Event("visibilitychange"));
        }, hidden);
      return { page, f, press, card, view, hide };
    }
    owner = await fresh();
    const { f, press } = owner;
    const png = await f.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 320;
      c.height = 180;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#2958ff";
      ctx.fillRect(0, 0, 320, 180);
      ctx.fillStyle = "white";
      ctx.font = "32px monospace";
      ctx.fillText("TEST CHART", 28, 100);
      return c.toDataURL().split(",")[1];
    });
    await press("#add-artwork");
    await f.locator("#image-file").setInputFiles({
      name: "chart.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
    for (const [key, value] of Object.entries({
      title: label,
      credit: "Fixture",
      alt: "White letters on a blue rectangle",
      rights: "Private test only",
    }))
      await f.fill("#image-" + key, value);
    await press("#review-upload");
    await f.locator("#confirm-rights").waitFor();
    await f.locator("#confirm-rights").press("Space");
    await f.locator("#confirm-upload:enabled").waitFor();
    await press("#confirm-upload");
    await owner.card.waitFor();
    assert.equal(
      await owner.card
        .locator("xpath=ancestor::article")
        .locator("[data-send-piece]")
        .count(),
      0,
    );
    const reader = await fresh();
    await reader.view();
    await reader.press("#add-pick");
    await reader.f.locator("#review").waitFor({ state: "hidden" });
    await reader.view();
    const other = await fresh();
    await other.view();
    const download = await fresh();
    await download.view();
    const list = await fresh(),
      pin = await fresh();
    const tile = (x) =>
      x.f.locator("[data-artwork-id]").filter({ hasText: label });
    await tile(list).getByRole("button", { name: /^Pin / }).press("Enter");
    await tile(list)
      .getByRole("button", { name: /^Unpin / })
      .waitFor();
    let files = 0,
      parts = 0;
    for (const x of [reader, other, download]) {
      x.page.on("download", () => files++);
      x.page.on("request", (r) => {
        if (r.url().endsWith("/readPart")) parts++;
      });
    }
    if (!probe) {
      await reader.f.evaluate(() => {
        const call = window.callShare;
        window.interrupt = "offline";
        window.callShare = async (method, input) => {
          if (method !== "lookupArtwork" || !window.interrupt)
            return call(method, input);
          const mode = window.interrupt;
          window.interrupt = null;
          if (mode === "offline") throw Error("Interrupted test read");
          const allowed = await call(method, input);
          return new Promise((resolve) => {
            window.resumeCheck = () => resolve(allowed);
          });
        };
      });
      await reader.hide(true);
      assert.equal(await reader.f.locator("#review img:visible").count(), 0);
      await reader.hide(false);
      await reader.f.getByText("Artwork hidden", { exact: true }).waitFor();
      assert.equal(await reader.f.innerText("#shelf"), "Shortlist (1)");
      assert.equal(await reader.card.count(), 1);
      await reader.f
        .getByRole("button", { name: "Check again", exact: true })
        .press("Enter");
      await reader.f.locator("#review img").waitFor();
      await reader.f.evaluate(() => {
        window.interrupt = "hold";
      });
      await reader.hide(true);
      await reader.hide(false);
      await reader.f.waitForFunction(
        () => typeof window.resumeCheck === "function",
      );
    }
    await reader.hide(true);
    await owner.view();
    await press("#show-withdraw");
    await press("#confirm-withdraw");
    await owner.card.waitFor({ state: "detached" });
    await tile(list).locator(".save-pick").press("Enter");
    await tile(pin).getByRole("button", { name: /^Pin / }).press("Enter");
    for (const x of [list, pin])
      await x.f.waitForFunction(
        () => !document.querySelector(".local-browser").inert,
      );
    console.log(
      engine.name(),
      "stale grid after shortlist, pin",
      await list.card.count(),
      await pin.card.count(),
      await pin.f.locator("[aria-label^='Unpin ']").count(),
    );
    if (!probe)
      for (const x of [list, pin]) {
        assert.equal(await x.card.count(), 0);
        assert.equal(await x.f.locator("[aria-label^='Unpin ']").count(), 0);
        assert.equal(
          await x.f.innerText("#see-library"),
          await f.innerText("#see-library"),
        );
      }
    await reader.hide(false);
    await other.press("#add-pick");
    await download.press("#download-image");
    for (const x of [other, download])
      await x.f
        .getByText("Unable to verify artwork", { exact: true })
        .waitFor();
    const state = async (x) => [
      await x.f.locator("#review img:visible").count(),
      await x.card.count(),
      await x.f.innerText("#shelf"),
      await x.f.innerText("#see-library"),
    ];
    if (!probe)
      await reader.f
        .getByText("Unable to verify artwork", { exact: true })
        .waitFor();
    if (!probe) {
      await reader.f.evaluate(() => window.resumeCheck());
      await reader.f.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      assert.equal(await reader.f.locator("#review img[src]").count(), 0);
      console.log(
        "PASS",
        engine.name(),
        "offline retained selection, retry reopened and late allowed reply ignored",
      );
    }
    console.log(
      engine.name(),
      rid,
      "return",
      await state(reader),
      "pick",
      await state(other),
      "save",
      await state(download),
      "downloads",
      files,
      "parts",
      parts,
    );
    assert.equal(files, 0);
    assert.equal(parts, 0);
    if (!probe)
      for (const x of [reader, other, download]) {
        assert.deepEqual((await state(x)).slice(0, 3), [0, 0, "Shortlist (0)"]);
        assert.equal(
          await x.f.innerText("#see-library"),
          await f.innerText("#see-library"),
        );
        assert(await x.f.isDisabled("#download-image"));
        assert(await x.f.isDisabled("#add-pick"));
      }
  } finally {
    await b.close();
  }
}
(async () => {
  await run(chromium);
  if (!probe) await run(webkit);
})().catch((e) => {
  console.error(e.stack.slice(0, 650));
  process.exitCode = 1;
});
