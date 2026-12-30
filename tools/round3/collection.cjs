// Test against a digest-verified local preview. All inputs are fictional.
const { chromium, webkit } = require(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = process.env.EVIDENCE_DIR || require("node:os").tmpdir();
const engine = process.env.ENGINE || "chromium";
const out = fs.mkdtempSync(path.join(root, engine + "-"));
console.log(out);
(async () => {
  const browser = await { chromium, webkit }[engine].launch({
    executablePath: process.env.BROWSER_BINARY || undefined,
  });
  try {
    const p = await browser.newPage({
      viewport: { width: 360, height: 800 },
      hasTouch: true,
      reducedMotion: "reduce",
    });
    const base =
      "http://127.0.0.1:" + (Number(process.env.PREVIEW_PORT) || 19476);
    await p.route("**/*", (r) =>
      new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
    );
    const errors = [];
    p.on("pageerror", (err) => errors.push(err.message));
    p.setDefaultTimeout(7000);
    const el = (sel) => p.locator(sel);
    const press = async (name) =>
      p.getByRole("button", { name, exact: true }).click();
    const open = async (app) => {
      await p.goto(base + "/" + app + "/");
      await el("main").first().waitFor();
      console.log(app);
    };
    const shot = async (name) => {
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth),
        360,
      );
      await p.screenshot({ path: path.join(out, name + ".png") });
      assert.deepEqual(errors, []);
    };
    const file = async (selector) => {
      const pending = p.waitForEvent("download");
      await el(selector).click();
      const d = await pending;
      const name = path.join(out, path.basename(d.suggestedFilename()));
      await d.saveAs(name);
      return name;
    };
    const upload = (id, name, text) =>
      el(id).setInputFiles({
        name,
        mimeType: "text/plain",
        buffer: Buffer.from(text),
      });
    const read = (name) => fs.readFileSync(name, "utf8");
    // Delay just one browser read, then type before its contents arrive.
    async function delayedRead(selector, source, field, replacement) {
      await p.evaluate(() => {
        const original = File.prototype.text;
        File.prototype.text = async function () {
          File.prototype.text = original;
          await new Promise((resolve) => (window.finishRead = resolve));
          return original.call(this);
        };
      });
      await el(selector).setInputFiles(source);
      await p.waitForFunction(() => typeof window.finishRead === "function");
      await el(field).fill(replacement);
      await p.evaluate(() => window.finishRead());
    }
    await open("cut");
    await el("#play").click();
    await p.waitForFunction(() =>
      document.querySelector("#number").textContent.startsWith("Shot 2"),
    );
    assert.match(await el("#number").innerText(), /Shot 2/);
    await el("#play").click();
    await el("#bpm").fill("90");
    await el("#bpm").press("Tab");
    assert.match(await el("#beats").innerText(), /1.5 \/ 4.5 \/ 9/);
    await el("#tap").click();
    await p.waitForTimeout(470);
    await el("#tap").click();
    assert.match(await el("#message").innerText(), /BPM · 2 taps/);
    const labels = read(await file("#labels"))
      .trim()
      .split("\n");
    assert.equal(labels.length, 3);
    assert.match(labels[2], /^3.000000\t6.000000\t3 Hold/);
    const board = await file("#save");
    await el("#reset").click();
    await el("#open").setInputFiles(board);
    await p.getByText(/Ready. Undo restores/).waitFor();
    assert.equal(
      +(await el("#bpm").inputValue()),
      JSON.parse(read(board)).tempo,
    );
    await shot("cut");
    await delayedRead("#open", board, "#direction", "Keep this direction");
    await p.getByText(/Your edit was kept/).waitFor();
    assert.equal(await el("#direction").inputValue(), "Keep this direction");
    await open("usage-explainer");
    await el("#first").fill("2026-01-01\nshed 0\nsand ~0\nbeach 200");
    await el("#last").fill("2026-01-02\nshed 41\nsand 64\nbeach ?");
    await el("#compare").click();
    assert.equal(await el("#net").innerText(), "+41 requests");
    assert.match(await el("#excluded").innerText(), /estimated 0 → 64/);
    const report = await file("#save");
    await el("#example").click();
    await el("#report").setInputFiles(report);
    await p.getByText("+41 requests").waitFor();
    await shot("usage");
    await open("sleeve");
    await el("#list").fill(
      (await el("#list").inputValue()).replace("Jetty", "Shore"),
    );
    await el("#apply").click();
    await el("#confirm").click();
    await el('[aria-label="Pin After dark"]').click();
    assert.match(await el("#lineage").innerText(), /Shore/);
    const family = await file("#branch");
    assert.equal(read(family).trim().split("\n").length, 2);
    assert.ok(!read(family).includes("Low tide"));
    await el("#open").setInputFiles(family);
    await p.waitForFunction(
      () => document.querySelectorAll("article").length === 2,
    );
    await shot("sleeve");
    await upload(
      "#open",
      "credits.txt",
      read(family).replace("Shore", "Riverbank"),
    );
    await el("#confirm").waitFor();
    assert.ok(await el("#branch").isDisabled());
    await el("#discard").click();
    assert.equal(await el("#list").inputValue(), read(family));
    await open("this-or-that");
    const pairs = await el("textarea[readonly]").inputValue();
    for (let i = 0; i < 5; i++) {
      await el(".side1").click();
      await p.waitForTimeout(280);
    }
    await p.getByText("Your picks", { exact: true }).waitFor();
    assert.equal(
      await el('[aria-label="Share blank pack"]').inputValue(),
      pairs,
    );
    await press("Shuffle and play");
    assert.equal(await el("ol").count(), 0);
    await press("Remix");
    await press("Shuffle questions and sides");
    assert.equal((await el("#pairs").inputValue()).split("\n").length, 5);
    await press("Start a fresh game");
    await shot("shuffle");
    await open("pass-the-phone");
    await press("Remix");
    await el("#editor-Quiz").fill(
      (await el("#editor-Quiz").inputValue()).replace("Moon camp", "Garden"),
    );
    await press("Use this pack");
    await el(".side1:visible").click();
    await press("Bracket");
    await el(".side2:visible").click();
    await press("Pass to the next player");
    await press("Keep playing");
    assert.equal(await el("ol").count(), 2);
    await press("Pass to the next player");
    await press("Clear rounds and pass");
    await shot("handoff");
    assert.equal(await el("ol").count(), 0);
    await press("Play Bracket");
    await press("Quiz");
    assert.equal(await el("ol").count(), 0);
    assert.match(
      await el('textarea[aria-label="Blank pack"]').first().inputValue(),
      /Garden/,
    );
    await shot("quiz");
    await open("top-nine");
    await p.getByText("Start from a template").click();
    await press("Live set");
    await press("Move 1 down");
    assert.equal(await el("#p0").inputValue(), "Bass solo");
    assert.match(await el("#alt").inputValue(), /#1 Bass solo/);
    const nine = await file("#json");
    await press("Location scout");
    await el("#load").setInputFiles(nine);
    await p.getByText("Board opened.").waitFor();
    const png = fs.readFileSync(await file("#png"));
    assert.equal(png.readUInt32BE(16), 1800);
    assert.equal(png.readUInt32BE(20), 2100);
    await shot("ranking");
    // Delay the actual browser callback so the next action can finish first.
    for (const action of ["none", "move", "save"]) {
      await el("#poster").evaluate((canvas) => {
        canvas.toBlob = (done) => { canvas.finish = () => done(null); };
      });
      await el("#png").click();
      if (action === "move") await press("Move 1 down");
      if (action === "save") {
        const copy = JSON.parse(read(await file("#json")));
        assert.deepEqual(copy, JSON.parse(await el("#board").inputValue()));
      }
      const status = await el("#status").textContent();
      if (action === "move") assert.match(status, /Swapped/);
      if (action === "save") assert.match(status, /top-nine\.json/);
      await el("#poster").evaluate((canvas) => {
        canvas.finish();
        delete canvas.finish;
        delete canvas.toBlob;
      });
      const after = await el("#status").textContent();
      if (action === "none") assert.match(after, /Could not save/);
      else assert.equal(after, status);
    }
    const edited = JSON.parse(await el("#board").inputValue());
    await el("#fallback summary").click();
    await el("#manual").waitFor();
    for (const mode of ["empty", "throw"]) {
      await el("#poster").evaluate((canvas, mode) => {
        canvas.toDataURL = () => {
          if (mode === "throw") throw new Error("Encoder unavailable");
          return "data:,";
        };
      }, mode);
      await el("#title").fill("New order " + mode);
      assert.equal(await el("#manual").isVisible(), false);
      assert.equal(await el("#manual").getAttribute("src"), null);
      const recovered = JSON.parse(read(await file("#json")));
      assert.deepEqual(recovered, { ...edited, title: "New order " + mode });
      await el("#poster").evaluate((canvas) => delete canvas.toDataURL);
      await el("#title").fill("Recovered " + mode);
      await el("#manual").waitFor();
    }
    assert.deepEqual(errors, []);
    console.log("Poster failure, stale callbacks and board recovery passed");
    await open("link-check");
    await el("#before").click();
    await el("#pin").click();
    await el("#after").click();
    assert.match(await el("#difference").innerText(), /2 removed, 0 new/);
    assert.match(read(await file("#save")), /2 removed, 0 new/);
    await shot("link");
    await open("launch-kit");
    await el("#export:enabled").waitFor();
    const archive = await file("#export");
    assert.ok(fs.statSync(archive).size > 5000);
    await el("#tab-proof summary").click();
    await el(".loupe").scrollIntoViewIfNeeded();
    assert.match(
      await el("#loupe-count").innerText(),
      /solid, .* partly transparent/,
    );
    await shot("loupe");
    await el("#config").setInputFiles(archive);
    await el("#saved-kit[open]").waitFor();
    assert.equal(await el("#pixel-count").count(), 1);
    await el("#saved-close").click();
    await el("#install summary").click();
    await el("#site-url").fill("https://example.org/gig/");
    const markup = await file("#site-save");
    await open("link-check");
    await el("#open").setInputFiles(markup);
    await el("#output").waitFor();
    assert.match(
      await el("#card").innerText(),
      /https:\/\/example.org\/gig\/social-1200x630.png/,
    );
    assert.match(await el("#warnings").innerText(), /browser tab/);
    await el("#head").fill("<title>Night Signal</title>\n" + read(markup));
    await el("#inspect").click();
    assert.equal(await el("#result").innerText(), "No markup warnings");
    await shot("handover");
    await open("migration-map");
    await el("#exercises summary").click();
    p.once("dialog", (dialog) =>
      dialog.message().startsWith("Replace all entries with 2")
        ? dialog.accept()
        : dialog.dismiss(),
    );
    await el("#staticExample").click();
    const rules = await file("#staticDownload");
    await el("#verifyStatic summary").click();
    await el("#staticFile").setInputFiles(rules);
    await p.getByText(/Every rule matches/).waitFor();
    await upload("#staticFile", "rules.txt", read(rules).replace("301", "302"));
    await p.getByText(/should give 301/).waitFor();
    await el("#fileIssues").scrollIntoViewIfNeeded();
    await shot("migration");
    await open("dock-drop");
    await el("#help").click();
    await el("#practice").click();
    assert.match(await el("#metric").innerText(), /Practice/i);
    await p.waitForFunction(
      () => document.getElementById("cue").textContent === "Drop now",
    );
    await p.keyboard.press("Space");
    await p.waitForFunction(
      () => document.getElementById("count").textContent !== "0",
    );
    await p.keyboard.press("p");
    await el("#panel[open]").waitFor();
    await shot("practice");
    await el("#menu").click();
    await el("#remix").click();
    await el("[name=title]").fill("Night Shift");
    await el("[name=pace]").selectOption("rush");
    const route = await file("#export");
    await delayedRead("#file", route, "[name=title]", "Keep this title");
    await p.getByText(/Your edits are safe/).waitFor();
    assert.equal(await el("[name=title]").inputValue(), "Keep this title");
    await el("#file").setInputFiles(route);
    await p.getByText(/Route loaded/).waitFor();
    await press("Play this remix");
    assert.equal(await el("h1").textContent(), "Night Shift");
    await el("#drop").click();
    assert.doesNotMatch(await el("#metric").innerText(), /Practice/i);
    await shot("route");
    console.log("Ten app journeys passed", engine);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
