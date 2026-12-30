const assert = require("node:assert/strict"),
  fs = require("node:fs");
const upstream = require("node:module").createRequire(
  process.env.APP_COMPOSER + "/package.json",
);
const { PNG } = upstream("pngjs"),
  jsQR = upstream("jsqr");
const [receipt, engine, prefix, operation] = process.argv.slice(2);
const rid = JSON.parse(fs.readFileSync(receipt)).releaseId;
async function run() {
  const browser = await require("playwright")[engine].launch();
  try {
    const { page, f } = await require(
      process.env.SPIN_HOST || "../../standard/result-host.cjs",
    ).open(browser, rid, engine === "webkit");
    assert.equal(new URL(page.url()).hostname, "127.0.0.1");
    if (operation === "motion")
      await page.emulateMedia({ reducedMotion: "no-preference" });
    const slots = engine === "webkit";
    await page.setViewportSize({ width: slots ? 390 : 1280, height: 870 });
    page.setDefaultTimeout(15000);
    const touch =
      slots &&
      (!process.env.SPIN_HOST ||
        (await page.evaluate(() => navigator.maxTouchPoints > 0)));
    const press = (selector) => (touch ? f.tap(selector) : f.click(selector));
    const click = (k) => press("[data-" + k + "]");
    const download = async (k, suffix, timeout = 18000) => {
      const pending = page.waitForEvent("download", { timeout });
      await click(k);
      const save = page.getByRole("button", { name: "Save", exact: true });
      if (
        await Promise.race([
          pending.then(() => false),
          save.waitFor({ timeout }).then(() => true),
        ])
      ) {
        if (touch) await save.tap();
        else await save.click();
      }
      const file = await pending;
      const name = file.suggestedFilename();
      assert(!name.includes(rid));
      const path = prefix + (suffix ?? "-" + name);
      await file.saveAs(path);
      return path;
    };
    await f.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async (t) => (window.copied = t) },
      }),
    );
    if (["stop", "stop-round", "reopen-stop"].includes(operation)) {
      const reopen = operation === "reopen-stop";
      let code, previous;
      if (reopen) {
        previous = JSON.parse(fs.readFileSync(prefix + "-stopped.json"));
        code = previous.commitment;
        await f.setInputFiles("#local-open", prefix + "-stopped.json");
      } else {
        await click("quick-preset=game");
        await f.selectOption("[name=bestOf]", "3");
        await click("share");
        await click("lock-wheel");
        await f.waitForSelector("[data-draw]:visible:enabled");
        code = await f.textContent("[data-commitment]");
        if (operation === "stop-round") {
          await click("draw");
          await f.waitForSelector("[data-draw]:visible:enabled");
        }
        if (!(await f.isVisible("[data-abandon]")))
          await click("session-heading");
        for (const accept of [false, true]) {
          const prompt = page.waitForEvent("dialog").then(async (d) => {
            const message = d.message();
            if (accept) await d.accept();
            else await d.dismiss();
            return message;
          });
          await click("abandon");
          assert.match(await prompt, /Abandon this session/);
          if (!accept) {
            assert(await f.isVisible("[data-draw]"));
            assert.equal(await f.textContent("[data-commitment]"), code);
          }
        }
      }
      await f.waitForFunction(
        () =>
          document.querySelector("[data-result]").textContent.trim() ===
          "This spin was stopped",
      );
      assert.equal(await f.textContent("[data-commitment]"), code);
      assert.equal(
        await f.getAttribute("[data-share]", "aria-controls"),
        "spin-share-dialog",
      );
      assert(!(await f.isVisible("[data-draw]")));
      await click("share");
      await f.waitForSelector("[data-share-dialog][open]");
      assert.equal(await f.innerText("[data-share-title]"), "Share draw");
      assert.match(
        await f.innerText("[data-share-description]"),
        /without a winner/,
      );
      for (const key of [
        "copy-link",
        "native-share",
        "x",
        "facebook",
        "discord",
        "story",
        "share-more",
        "replay-video",
        "share-url",
        "share-social",
        "pack-save",
        "challenge",
      ]) {
        assert(!(await f.isVisible("[data-" + key + "]")), key);
      }
      assert.equal(await f.inputValue("[data-share-url]"), "");
      await click("show-qr");
      assert.match(
        await f.innerText("[data-room-instruction]"),
        /compare the draw code/,
      );
      const png = PNG.sync.read(fs.readFileSync(await download("save-qr")));
      assert.equal(
        jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data,
        code,
      );
      await click("show-qr");
      const result = JSON.parse(
        fs.readFileSync(
          await download(
            "abandoned-receipt",
            reopen ? "-reopened.json" : "-stopped.json",
          ),
        ),
      );
      assert.equal(result.status, "abandoned");
      assert.equal(result.commitment, code);
      assert.equal(result.config.bestOf, 3);
      assert(!("owner" in result));
      assert(
        await (
          await import("../../spin/upstream/src/lib/spin-protocol.mjs")
        ).verifySpin(result),
      );
      const { inspectRecord } = await import(
        process.env.APP_COMPOSER + "/src/lib/spin-record.mjs"
      );
      const checked = await inspectRecord(
        new Blob([JSON.stringify(result)]),
        code,
      );
      assert.equal(checked.state, "matched");
      assert.deepEqual(checked.record, result);
      if (reopen) assert.deepEqual(result, previous);
      else assert.equal(result.rounds.length, operation === "stop" ? 0 : 1);
      await page.keyboard.press("Escape");
      await f.waitForSelector("[data-share-dialog]", { state: "hidden" });
      assert(!(await f.isVisible("[data-draw]")));
      console.log(
        "PASS",
        engine,
        operation,
        result.rounds.length,
        "rounds, verified stopped record and QR",
      );
      return;
    }
    if (operation === "covers") {
      const { createHash } = require("node:crypto");
      const pins = require("./invitations.json");
      const state = () =>
        f.evaluate(() => [
          document.querySelector("[name=question]").value,
          ...Array.from(
            document.querySelectorAll("[data-control=label]"),
            (el) => el.value,
          ),
        ]);
      const save = async (id) => {
        const before = await state();
        const initial = f.url();
        await click("share");
        const art = f.locator("[data-pack-preview]");
        await art.evaluate((el) => el.decode());
        const source = await art.evaluate((el) => new URL(el.src).pathname);
        const path = source.slice(new URL(initial).pathname.length - 1);
        assert(path.endsWith("/" + id + ".jpg"), path);
        assert(pins[path], path);
        if (id === "game") {
          for (const reason of ["declined", "refused"]) {
            await f.evaluate((reason) => {
              const orig = window.saveToHost;
              window.saveToHost = async () => {
                window.saveToHost = orig;
                throw Error("Export " + reason);
              };
            }, reason);
            await click("pack-save");
            await f.waitForFunction(
              (text) =>
                document
                  .querySelector("[data-share-feedback]")
                  .textContent.startsWith(text),
              reason === "declined" ? "Save cancelled" : "Couldn’t confirm",
            );
          }
        }
        const file = await download("pack-save");
        assert(file.endsWith("-" + id + ".jpg"));
        assert.equal(
          createHash("sha256").update(fs.readFileSync(file)).digest("hex"),
          pins[path],
        );
        assert.equal(f.url(), initial);
        assert(await f.isVisible("[data-share-dialog][open]"));
        assert.deepEqual(await state(), before);
        await page.keyboard.press("Escape");
        await f.waitForSelector("[data-share-dialog]", { state: "hidden" });
        console.log("PASS exact cover and draft preserved", id, engine);
      };
      await click("quick-preset=game");
      await save("game");
      await click("quick-preset=weekend");
      await save("weekend");
      await click("view=slots");
      await click("game-spark");
      await save("slots");
      await click("edit-choices");
      await f.fill("[name=question]", "Which game shall we play now?");
      await click("editor-done");
      await click("share");
      await f.waitForSelector("[data-share-dialog][open]");
      assert(!(await f.isVisible("[data-pack-save]")));
      return;
    }
    if (operation === "receive") {
      const original = JSON.parse(fs.readFileSync(prefix + "-record.json"));
      await f.setInputFiles("#local-open", prefix + "-record.json");
      await f.waitForFunction(
        (code) =>
          document.querySelector("[data-commitment]").textContent === code,
        original.commitment,
      );
      assert.equal(
        (await f.innerText("[data-result]")).trim(),
        original.config.entries[original.winner],
      );
      assert.equal(
        await f.textContent("[data-full-question]"),
        original.config.question,
      );
      await click("share");
      await press("#full-media");
      await press("[data-share-more] summary");
      const restored = JSON.parse(
        fs.readFileSync(await download("receipt", "-reopened.json")),
      );
      assert.deepEqual(restored, original);
      console.log(
        "PASS verified import, same result and exact record after re-export",
        engine,
      );
      return;
    }
    if (slots) {
      await click("view=slots");
      if (await f.isVisible("[data-game-skip]")) await click("game-skip");
    }
    await click("quick-preset=game");
    await click("share");
    await click("lock-wheel");
    await f.waitForSelector("[data-draw]:visible:enabled");
    const code = await f.textContent("[data-commitment]");
    assert.match(code, /^[a-f0-9]{64}$/);
    assert(!(await f.isVisible("[data-share-dialog]")));
    await click("draw");
    await f.waitForSelector("[data-spin-again]:visible:enabled", {
      timeout: 14000,
    });
    const winner = (await f.innerText("[data-result]")).trim();
    const question = await f.inputValue("[name=question]");
    assert.equal(await f.textContent("[data-commitment]"), code);
    console.log("PASS lock before draw");
    await click("share");
    assert.equal(
      await f.inputValue("#result-sheet textarea"),
      "Spin winner: " + winner,
    );
    await press("#full-media");
    await f.waitForSelector("[data-share-dialog][open]");
    for (const k of [
      "copy-link",
      "native-share",
      "x",
      "facebook",
      "discord",
      "pack-post",
      "share-url",
    ])
      assert(!(await f.isVisible("[data-" + k + "]")), k);
    assert.equal(await f.inputValue("[data-share-url]"), "");
    if (operation === "video" || operation === "motion") {
      if (!(await f.isVisible("[data-replay-video]")))
        throw Error("Video unsupported");
      await click("replay-video");
      await f.waitForFunction(
        () =>
          !document.querySelector("[data-save-replay]").hidden ||
          !document.querySelector("[data-replay-video]").disabled,
        null,
        { timeout: 20000 },
      );
      assert(
        await f.isVisible("[data-save-replay]"),
        await f.innerText("[data-share-feedback]"),
      );
      const path = await download("save-replay", null, 10000);
      assert(/spin-replay\.(mp4|webm)$/.test(path));
      fs.writeFileSync(prefix + "-video-code.txt", code);
      if (operation === "motion") {
        await press("[data-share-more] summary");
        const record = JSON.parse(
          fs.readFileSync(await download("receipt", "-record.json")),
        );
        assert.equal(record.commitment, code);
        assert.equal(record.config.entries[record.winner], winner);
        assert(
          await (
            await import("../../spin/upstream/src/lib/spin-protocol.mjs")
          ).verifySpin(record),
        );
        const other =
          await require("playwright")[slots ? "chromium" : "webkit"].launch();
        try {
          for (const player of [browser, other]) {
            const playback = await player.newPage();
            const samples = await playback.evaluate(
              async ({ bytes, mime }) => {
                const video = document.createElement("video");
                document.body.appendChild(video);
                video.muted = true;
                video.playsInline = true;
                const wait = (type) =>
                  new Promise((resolve, reject) => {
                    const timeout = setTimeout(
                      () => reject(Error(type)),
                      15000,
                    );
                    video.addEventListener(
                      type,
                      () => {
                        clearTimeout(timeout);
                        resolve();
                      },
                      { once: true },
                    );
                    video.onerror = () => reject(Error(video.error.message));
                  });
                const ready = wait("loadeddata");
                video.src = URL.createObjectURL(
                  new Blob(
                    [Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))],
                    { type: mime },
                  ),
                );
                await ready;
                const end = wait("ended");
                await video.play();
                await end;
                if (
                  video.currentTime < 5 ||
                  video.videoWidth !== 1080 ||
                  video.videoHeight !== 1920
                )
                  throw Error("Incomplete replay");
                const canvas = document.createElement("canvas");
                canvas.width = canvas.height = 184;
                const ctx = canvas.getContext("2d"),
                  samples = [];
                for (const t of [0.5, 1.5, video.duration - 0.4]) {
                  const seek = wait("seeked");
                  video.currentTime = t;
                  await seek;
                  if (Math.abs(video.currentTime - t) > 0.15)
                    throw Error("Seek failed");
                  ctx.drawImage(video, 46, 1450, 184, 184, 0, 0, 184, 184);
                  samples.push(canvas.toDataURL().split(",")[1]);
                }
                return samples;
              },
              {
                bytes: fs.readFileSync(path).toString("base64"),
                mime: path.endsWith(".mp4") ? "video/mp4" : "video/webm",
              },
            );
            for (const bytes of samples) {
              const png = PNG.sync.read(Buffer.from(bytes, "base64"));
              assert.equal(
                jsQR(new Uint8ClampedArray(png.data), 184, 184)?.data,
                code,
              );
            }
            await playback.close();
            console.log(
              "PASS playback, seek and draw code",
              engine,
              player.browserType().name(),
            );
          }
        } finally {
          await other.close();
        }
      }
      console.log("PASS replay download", engine);
      return;
    }
    await click("show-qr");
    const bytes = await f
      .locator("[data-room-code] canvas")
      .evaluate((c) => c.toDataURL().split(",")[1]);
    const qr = PNG.sync.read(Buffer.from(bytes, "base64"));
    const saved = PNG.sync.read(fs.readFileSync(await download("save-qr")));
    assert.deepEqual(saved.data, qr.data);
    assert.equal(
      jsQR(new Uint8ClampedArray(qr.data), qr.width, qr.height)?.data,
      code,
    );
    await click("show-qr");
    await press("[data-share-more] summary");
    await click("copy-caption");
    assert.equal(
      await f.evaluate(() => window.copied),
      question + "\n" + winner + " wins!",
    );
    await click("copy-alt");
    assert.equal(
      await f.evaluate(() => window.copied),
      "Spin " +
        (slots ? "slots" : "wheel") +
        " for “" +
        question +
        "”. " +
        winner +
        " wins! 1 spin.",
    );
    for (const [error, expected] of [
      ["Export declined", "Save cancelled"],
      ["Export refused", "Couldn’t confirm"],
    ]) {
      await f.evaluate((message) => {
        const original = window.saveToHost;
        window.saveToHost = async () => {
          window.saveToHost = original;
          throw Error(message);
        };
      }, error);
      await click("receipt");
      await f.waitForFunction(
        (prefix) =>
          document
            .querySelector("[data-share-feedback]")
            .textContent.startsWith(prefix),
        expected,
      );
    }
    const record = JSON.parse(
      fs.readFileSync(await download("receipt", "-record.json")),
    );
    assert.equal(record.commitment, code);
    assert.equal(record.config.entries[record.winner], winner);
    assert(!("owner" in record));
    assert(
      await (
        await import("../../spin/upstream/src/lib/spin-protocol.mjs")
      ).verifySpin(record),
    );
    console.log(
      "PASS private caption, alt text, exact QR, complete verified receipt",
    );
    for (const [id, w, h, x, y, size] of [
      ["portrait", 1080, 1350, 54, 1157, 148],
      ["square", 1080, 1080, 54, 904, 148],
      ["story", 1080, 1920, 64, 1468, 148],
      ["landscape", 1200, 630, 42, 475, 120],
    ]) {
      await press('[data-format="' + id + '"]');
      await f
        .waitForSelector("[data-save-image]:enabled")
        .catch(async (error) => {
          console.log(
            id,
            await f.innerText("[data-image-feedback]"),
            await f.locator("[data-format]:checked").getAttribute("value"),
          );
          throw error;
        });
      const file = await download("save-image");
      assert(file.endsWith("spin-" + id + ".png"));
      const png = PNG.sync.read(fs.readFileSync(file));
      assert.deepEqual([png.width, png.height], [w, h]);
      const crop = new PNG({ width: size, height: size });
      PNG.bitblt(png, crop, x, y, size, size, 0, 0);
      assert.equal(
        jsQR(new Uint8ClampedArray(crop.data), size, size)?.data,
        code,
        id,
      );
      console.log("PASS", id, w, h, "decoded commitment");
    }
    await f.evaluate(() => {
      const original = window.saveToHost;
      window.saveToHost = async (name, file) => {
        const first = file;
        window.saveToHost = async (next, retry) => {
          window.reusedStory = first === retry && name === next;
          window.saveToHost = original;
          return original(next, retry);
        };
        throw Error("Export refused");
      };
    });
    await click("story");
    await f.waitForFunction(() =>
      document
        .querySelector("[data-share-feedback]")
        .textContent.startsWith("Save unconfirmed"),
    );
    const story = PNG.sync.read(fs.readFileSync(await download("story")));
    assert.equal(await f.evaluate(() => window.reusedStory), true);
    console.log("PASS same Story file on retry");
    assert.deepEqual([story.width, story.height], [1080, 1920]);
    await f.evaluate(() => {
      const original = window.saveToHost;
      window.saveToHost = () =>
        new Promise((resolve) => {
          window.finishExport = () => {
            window.saveToHost = original;
            resolve();
          };
        });
    });
    await click("receipt");
    await f.waitForFunction(() => window.finishExport !== undefined);
    assert(await f.isDisabled("[data-receipt]"));
    assert(
      await f
        .locator("[data-share-dialog]")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await page.keyboard.press("Escape");
    await f.waitForSelector("[data-share-dialog]", { state: "hidden" });
    await click("fresh-play");
    await click("share");
    assert(await f.isVisible("[data-copy-link]"));
    await f.evaluate(() => window.finishExport());
    assert.equal(await f.textContent("[data-share-feedback]"), "");
    assert.equal(await f.inputValue("[data-share-caption]"), "");
    assert.equal(
      new URL(await f.inputValue("[data-share-url]")).searchParams.get(
        "preset",
      ),
      "game",
    );
    // A slow canvas encode can outlive the host gesture. Never send an
    // earlier result to a new invitation, even when the filenames match.
    await f.evaluate(() => {
      const encode = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
        return encode.call(
          this,
          (blob) => setTimeout(() => callback(blob), 3200),
          ...args,
        );
      };
    });
    await click("story");
    await f.waitForFunction(
      () =>
        document
          .querySelector("[data-share-feedback]")
          .textContent.startsWith("Story ready"),
      null,
      { timeout: 30000 },
    );
    const invite = PNG.sync.read(
      fs.readFileSync(await download("story", "-invite.png")),
    );
    const crop = new PNG({ width: 320, height: 320 });
    PNG.bitblt(invite, crop, 84, 1322, 320, 320, 0, 0);
    assert.equal(
      jsQR(new Uint8ClampedArray(crop.data), 320, 320)?.data,
      await f.inputValue("[data-share-url]"),
    );
    console.log("PASS delayed Story, fresh draft QR");
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
