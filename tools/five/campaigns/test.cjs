const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const [r, where] = process.argv.slice(2);
const rid = JSON.parse(fs.readFileSync(r + "/share/local.log")).active;
const open = require(process.env.SHARE_HOST).open;
const plans = [
  "first-app",
  "top-nine",
  "keep-the-map",
  "it-kept-working",
  "build-break",
  "two-intros",
];
const channels = ["bluesky", "message", "x"];
const read = (path) => JSON.parse(fs.readFileSync(path));
(async () => {
  await Promise.all(
    [chromium, webkit].map(async (engine) => {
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
        const file = async (k, name) => {
          const [d] = await Promise.all([
            page.waitForEvent("download", { timeout: 7000 }),
            typeof k === "string" ? click(k) : k.click(),
          ]);
          assert.equal(d.suggestedFilename(), name);
          await page.waitForTimeout(380);
          await d.saveAs(dir + "/" + name);
          return dir + "/" + name;
        };
        await f.click("#campaigns");
        await L("work").waitFor();
        for (const plan of plans) {
          await L("plan").selectOption(plan);
          await L("work").waitFor();
          for (const channel of channels) {
            await L("channel").selectOption(channel);
            await L("work").waitFor();
            const key = plan + "-" + channel,
              rec = read("public/" + key + ".json");
            const check = async (value, msg) => {
              await L("link").fill(value);
              await click("check");
              assert.match(await L("match").innerText(), msg);
            };
            assert.equal(await L("picture").getAttribute("alt"), rec.alt);
            assert((await L("text").inputValue()).endsWith(rec.link));
            const txt = await file("save", key + "-draft.txt");
            assert(
              fs
                .readFileSync(txt)
                .equals(fs.readFileSync("public/" + key + ".txt")),
            );
            assert.deepEqual(
              read(await file("record", key + "-links.json")),
              rec,
            );
            assert(
              await L("room").evaluate((x) => x.scrollWidth <= x.clientWidth),
            );
            if (plan === "build-break") {
              if (channel === "bluesky") {
                await L("room").evaluate((x) => (x.scrollTop = 0));
                await shot("draft");
                await check(
                  rec.link.slice(0, -1) + (rec.link.endsWith("a") ? "b" : "a"),
                  /No match/,
                );
                await shot("stale");
              }
              await check(
                read("public/first-app-" + channel + ".json").link,
                /No match/,
              );
              await check(
                read(
                  "public/" +
                    plan +
                    "-" +
                    (channel === "x" ? "message" : "x") +
                    ".json",
                ).link,
                /No match/,
              );
              await check(rec.link + "#extra", /No match/);
            }
            await check(rec.direct, /Exact match/);
            await check(rec.managed, /Exact match/);
            console.log("PASS", engine.name(), key);
          }
          await L("qr").evaluate((x) => (x.open = true));
          const record = read(await file("links", plan + "-qr-links.json"));
          assert.equal(
            record.revision,
            read("public/" + plan + "-x.json").revision,
          );
          assert.equal(record.placements.length, 2);
          for (const [i, item] of record.placements.entries()) {
            const block = L("codes").locator(":scope > div").nth(i);
            for (const ext of ["svg", "png"])
              await file(
                block.getByText(ext.toUpperCase(), { exact: true }),
                item.name + "." + ext,
              );
          }
          assert(
            await L("room").evaluate((x) => x.scrollWidth <= x.clientWidth),
          );
          if (plan === "build-break") await shot("codes");
          console.log("PASS codes", engine.name(), plan);
        }
        await click("close");
        if (where === "local") {
          await page.route(
            "**/campaign/internet-workshop-20261122/the-small-build-v1-480.webp",
            (r) => r.fulfill({ status: 200, body: "bad" }),
          );
          await f.click("#campaigns");
          await L("plan").selectOption("first-app");
          await L("state").filter({ hasText: "unavailable" }).waitFor();
          assert(await L("work").isHidden());
          await L("plan").selectOption("top-nine");
          await L("work").waitFor();
          console.log("PASS corrupted preview rejected and recovered");
        }
      } catch (e) {
        if (a) {
          console.log(
            await a.f
              .locator("#campaign-state")
              .textContent({ timeout: 500 })
              .catch(() => ""),
          );
          await a.page.screenshot({
            path: r + "/error-" + engine.name() + ".jpg",
          });
        }
        console.log(e.stack.slice(0, 500));
        process.exitCode = 1;
      } finally {
        await b.close();
      }
    }),
  );
})();
