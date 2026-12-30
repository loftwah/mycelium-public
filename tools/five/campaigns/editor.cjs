const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const [r, where] = process.argv.slice(2);
const rid = JSON.parse(fs.readFileSync(r + "/share/local.log")).active;
const open = require(process.env.SHARE_HOST).open;
(async () => {
  for (const engine of [chromium, webkit]) {
    const b = await engine.launch();
    let a;
    try {
      a = await open(b, rid);
      const { page, f } = a;
      const dir = r + "/" + where + "-" + engine.name();
      fs.mkdirSync(dir, { recursive: true });
      if (engine === webkit)
        await page.setViewportSize({ width: 390, height: 844 });
      const L = (k) => f.locator("#campaign-" + k),
        click = (k) => L(k).click();
      const shot = (n) =>
        page.screenshot({ path: dir + "/" + n + ".jpg", quality: 92 });
      const file = async (k, name, tag) => {
        const [d] = await Promise.all([
          page.waitForEvent("download", { timeout: 10000 }),
          click(k),
        ]);
        assert.equal(d.suggestedFilename(), name);
        await d.saveAs(dir + "/" + tag);
        return fs.readFileSync(dir + "/" + tag, "utf8");
      };
      await f.click("#campaigns");
      await L("work").waitFor();
      const channel = async (x) => {
        await L("channel").selectOption(x);
        await L("work").waitFor();
      };
      await L("plan").selectOption("build-break");
      await L("work").waitFor();
      await channel("bluesky");
      const expand = (k) => L(k).locator(":scope > summary").click();
      await expand("editor");
      const old = await L("text").inputValue();
      for (const v of [" ", "🧡".repeat(301)]) {
        await L("caption").fill(v);
        assert(await L("save").isDisabled());
        assert(await L("copy").isDisabled());
      }
      const sample = "Moonlight, popcorn and a film? 🍿";
      await L("caption").fill(sample);
      const edited = await L("text").inputValue();
      assert(edited.startsWith(sample));
      assert(edited.endsWith(old.slice(old.indexOf("Artwork by"))));
      await shot("edited");
      assert(
        (
          await file("save", "build-break-bluesky-draft.txt", "edited.txt")
        ).includes(edited),
      );
      await expand("calendar");
      await L("time").fill("2001-01-01T10:00");
      await click("ics");
      assert.match(await L("when").innerText(), /future/);
      await L("time").fill("2035-02-22T11:30");
      const reminder = async (name) =>
        (await file("ics", "campaign-review.ics", name)).replace(/\r\n /g, "");
      const plain = await reminder("plain.ics");
      assert(!plain.includes("Moonlight"));
      assert(plain.includes("CLASS:PRIVATE"));
      assert(plain.includes("/build-break?placement=bluesky"));
      await L("include").check();
      const withText = await reminder("included.ics");
      assert(withText.includes("popcorn"));
      assert(withText.includes("Tech on film"));
      await shot("reminder");
      await channel("x");
      assert(!(await L("include").isChecked()));
      await expand("x");
      await L("volume").fill("3");
      assert.match(await L("quote").innerText(), /0.60/);
      await L("other").selectOption("timeout");
      assert(await L("checked").isVisible());
      await click("checked");
      assert(await L("checked").isHidden());
      const t = await file("template", "campaign-totals.csv", "template.csv");
      const upload = async (s) => {
        await L("file").setInputFiles({
          name: "local.csv",
          mimeType: "text/csv",
          buffer: Buffer.from(s),
        });
      };
      const csv = t
        .replaceAll("YYYY-MM-DD", "2020-03-15")
        .replace("COUNT", "18")
        .replace("COUNT", "7");
      await upload(csv);
      await L("report")
        .filter({ hasText: "Clicks 18 · Page loads 7" })
        .waitFor();
      await shot("totals");
      await upload(csv.replace("build-break", "other"));
      await L("report").filter({ hasText: "Check row" }).waitFor();
      await click("clear");
      assert.equal(await L("report").innerText(), "");
      await channel("bluesky");
      await expand("editor");
      assert.equal(await L("text").inputValue(), edited);
      await click("reset");
      assert.equal(await L("text").inputValue(), old);
      assert(await L("room").evaluate((x) => x.scrollWidth <= x.clientWidth));
      console.log(
        "PASS",
        engine.name(),
        "edits, over limit, switch, reset, reminders, X template, counts, wrong tags, clear",
      );
    } catch (e) {
      if (a)
        await a.page.screenshot({
          path: r + "/editor-error-" + engine.name() + ".jpg",
        });
      console.log(e.stack.slice(0, 550));
      process.exitCode = 1;
    } finally {
      await b.close();
    }
  }
})();
