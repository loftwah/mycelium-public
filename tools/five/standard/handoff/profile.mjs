import launchBrowser from "../../browser-check.cjs";
// Only a disposable, loopback recovery host with an empty member profile.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  url,
  key,
  installations,
  open,
  chromium,
  webkit,
} from "../trial-host.mjs";
const pin = JSON.parse(
  readFileSync(new URL("../recovery.json", import.meta.url)),
).Linkarooie;
const slug = "maestro-profile";
const installed = (await installations()).find(
  (x) => x.installationId === slug,
);
assert.equal(installed.appId, pin.appId);
const routed = process.argv[2] && JSON.parse(readFileSync(process.argv[2]));
if (routed) assert.equal(routed.appId, pin.appId);
assert.equal(
  installed.release.artifact.artifactDigest,
  routed ? routed.releaseDigest : pin.digest,
);
let copied;
const handle = "larkstudio";
async function visit(engine, shown) {
  const b = await launchBrowser(engine);
  const touch = engine === webkit && process.env.TEST_MOUSE !== "1";
  try {
    const page = await b.newPage({
      reducedMotion: "reduce",
      hasTouch: touch,
      viewport: { width: 1300, height: 950 },
    });
    page.setDefaultTimeout(10000);
    await page.route("**/*", (r) =>
      r.request().url().startsWith("blob:null/") ||
      new URL(r.request().url()).origin === url
        ? r.continue()
        : r.abort(),
    );
    const address = new URL("/apps/tourtois/", url);
    address.search = new URLSearchParams({
      app: pin.appId,
      intent: "navigate",
      profile: handle,
    });
    if (routed) {
      await page.addInitScript(
        ({ allow, supported }) => {
          Object.defineProperty(navigator, "share", {
            configurable: true,
            value: !supported
              ? undefined
              : async (payload) => {
                  window.shareCalls ??= [];
                  window.shareCalls.push(payload);
                  if (window.shareCalls.length === 1)
                    throw new DOMException("Cancelled", "AbortError");
                  if (window.shareCalls.length === 2)
                    throw new DOMException("Unavailable", "NotAllowedError");
                },
          });
          // Capture the browser boundary without touching the system clipboard.
          Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: {
              writeText: async (text) => {
                if (!allow) throw new DOMException("Denied", "NotAllowedError");
                window.lastCopy = text;
              },
            },
          });
        },
        { allow: engine === chromium, supported: shown === "Encore" },
      );
    }
    await page.goto(copied || address.href);
    const login = new URL(page.url());
    assert.equal(login.origin, url);
    assert.equal(login.pathname, "/login");
    assert.equal(login.search, address.search);
    const action = new URL(
      await page.locator('form[method="post"]').first().getAttribute("action"),
      login,
    );
    assert.equal(action.origin, url);
    assert.equal(action.pathname, "/login");
    assert.equal(action.search, address.search);
    try {
      await page.locator("input:visible").fill(key);
      await page.locator("input:visible").press("Enter");
    } catch {
      throw Error("Trial sign-in failed");
    }
    await page.waitForURL(
      (u) => u.origin === url && u.pathname === address.pathname,
    );
    const frame = page
      .frameLocator('iframe[src*="/ui/maestro-profile/"]')
      .first();

    const dialog = frame.locator('dialog[open][aria-label="@' + handle + '"]');
    if (shown) {
      await dialog
        .locator(".lk-reader")
        .getByText(shown, { exact: true })
        .filter({ visible: true })
        .first()
        .waitFor();
      assert.doesNotMatch(
        await dialog.textContent(),
        shown === "Encore" ? /Concert/ : /Concert [12]/,
      );
    } else {
      await dialog
        .getByText(
          "No profile is currently shared under this handle in Oyster.",
        )
        .waitFor();
      assert.doesNotMatch(await dialog.textContent(), /Concert|Encore/);
    }
    const copy = dialog.locator("[data-copy-profile]");
    if (!shown || !routed) assert.equal(await copy.count(), 0);
    else {
      const native = dialog.locator("[data-share-profile]");
      const manual = dialog.locator("[data-share-fallback]");
      assert.equal(await native.isVisible(), shown === "Encore");
      for (let i = 1; shown === "Encore" && i <= 3; i++) {
        await native.press("Enter");
        await native.evaluate(async (button) => {
          if (button.disabled)
            await new Promise((resolve) => {
              const observer = new MutationObserver(() => {
                if (!button.disabled) {
                  observer.disconnect();
                  resolve();
                }
              });
              observer.observe(button, { attributes: true });
            });
        });
        const calls = await native.evaluate(() => window.shareCalls);
        assert.equal(calls.length, i);
        assert.deepEqual(calls[i - 1], {
          url: address.href,
          title: "Lark Studio",
          text: "",
        });
        assert.equal(await manual.isVisible(), i === 2);
        assert.equal(
          await dialog.locator("[data-share-status]").textContent(),
          i === 2
            ? "Sharing is unavailable here. Copy the page link below."
            : "",
        );
      }
      if (shown === "Encore") await copy.press("Enter");
      else if (touch) await copy.tap();
      else await copy.click();
      const status = dialog.locator("[data-share-status]");
      await status
        .filter({ hasText: /Link copied|Copy the selected/ })
        .waitFor();
      const fallback = dialog.locator("[data-share-fallback] input");
      assert.equal(
        (await status.textContent()) === "Link copied.",
        engine === chromium,
      );
      if ((await status.textContent()) === "Link copied.") {
        assert.equal(engine.name(), "chromium");
        const frames = await Promise.all(
          page
            .frames()
            .map((frame) =>
              frame.evaluate(() => window.lastCopy).catch(() => null),
            ),
        );
        assert.deepEqual(frames.filter(Boolean), [address.href]);
        copied = frames.find(Boolean);
        assert(await fallback.isHidden());
        console.log(engine.name(), "host copied");
      } else {
        assert(await fallback.isVisible());
        const selected = await fallback.evaluate(
          (i) =>
            i.readOnly &&
            document.activeElement === i &&
            i.value.slice(i.selectionStart, i.selectionEnd),
        );
        assert.equal(selected, address.href);
        copied = selected;
        console.log(engine.name(), "manual copy");
      }
    }
    assert.equal(await dialog.count(), 1);
    assert.equal(new URL(page.url()).search, "");
    console.log(engine.name(), shown || "withdrawn", "after login");
  } finally {
    await b.close();
  }
}
const browser = await chromium.launch();
try {
  const { f } = await open(browser, slug, installed.release.releaseId);
  await f.waitForFunction(() => typeof window.linkarooie?.api === "function");
  const call = (m, p = {}) =>
    f.evaluate(
      ([method, input]) => window.linkarooie.api(method, input),
      [m, p],
    );
  const before = await call("loadProfile");
  assert(before.status === 200 && !before.profile && !before.shownHandle);
  let version;
  try {
    const profile = await f.evaluate((handle) => {
      const p = window.linkarooie.blank();
      Object.assign(p.config, { title: "Lark Studio", handle });
      p.cards = ["published", "draft", "hidden"].map((status, i) => ({
        id: crypto.randomUUID(),
        title: "Concert " + i,
        group: "Music",
        status,
        description: "A song from the coast.",
        icon: "music",
        pinned: i === 0,
        url: "https://example.org/concert/" + i,
      }));
      return p;
    }, handle);
    const save = await call("saveProfile", {
      profile,
      version: before.version,
    });
    assert.equal(save.status, 200);
    version = save.version;
    const shown = await call("showProfile", { version });
    assert.equal(shown.status, 200);
    version = shown.version;

    for (const engine of [chromium, webkit]) await visit(engine, "Concert 0");
    profile.cards[0].title = "Encore";
    const edit = await call("saveProfile", { profile, version });
    assert.equal(edit.status, 200);
    version = edit.version;
    const republish = await call("showProfile", { version });
    assert.equal(republish.status, 200);
    version = republish.version;
    for (const engine of [chromium, webkit]) await visit(engine, "Encore");
    const hidden = await call("hideProfile", { version });
    assert.equal(hidden.status, 200);
    version = hidden.version;
    for (const engine of [chromium, webkit]) await visit(engine, false);
  } finally {
    if (version !== undefined) {
      const current = await call("loadProfile");
      assert.equal(current.version, version);
      assert.equal(current.profile.config.handle, handle);
      if (current.shownHandle) {
        const hide = await call("hideProfile", { version });
        assert.equal(hide.status, 200);
        version = hide.version;
      }
      assert.equal((await call("clearProfile", { version })).status, 200);
      const empty = await call("loadProfile");
      assert(!empty.profile && !empty.shownHandle);
      console.log("Fictional profile cleared");
    }
  }
} finally {
  await browser.close();
}
