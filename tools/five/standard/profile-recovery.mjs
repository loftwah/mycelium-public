// Run only on a disposable Oyster with just the earlier Linkarooie installed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  open,
  chromium,
  webkit,
  key,
  url,
  installations,
} from "./trial-host.mjs";
import { installRelease } from "./node_modules/@fungi.computer/oyster/dist/pack.js";
import {
  parseRelease,
  verifyRelease,
} from "./node_modules/@fungi.computer/oyster/dist/host.js";

const [previous, current] = process.argv.slice(2);
const slug = "maestro-profile";
const appId = "app_a222ca8d8fccf4d95c847";
const releases = new Map();
for (const [folder, digest] of [
  [
    previous,
    "sha256:bc53e06d3ccaa0afb1d82ef74356501f35757b13df26ca9dc61bda681ae4637d",
  ],
  [
    current,
    JSON.parse(readFileSync(join(import.meta.dirname, "../profiles/pins.json")))
      .modern,
  ],
]) {
  const release = parseRelease(
    JSON.parse(readFileSync(join(folder, "release.json"))),
  );
  assert.equal(release.appId, appId);
  assert.equal(release.artifact.artifactDigest, digest);
  await verifyRelease(
    {
      get(ref) {
        assert.match(ref, /^artifact:[a-zA-Z0-9.-]+$/);
        return readFileSync(join(folder, "artifacts", ref.slice(9)));
      },
    },
    release,
  );
  releases.set(folder, release);
}
let instance;
async function check(folder) {
  const rows = await installations();
  assert.equal(rows.length, 1);
  const [r] = rows;
  assert.equal(r.installationId, slug);
  assert.equal(r.appId, appId);
  assert.equal(r.status, "enabled");
  assert.deepEqual(r.release, releases.get(folder));
  assert.deepEqual(r.authority.approvedGrants, []);
  instance ??= r.instanceId;
  assert(instance && instance === r.instanceId);
}
async function change(from, to, interrupt = false) {
  await check(from);
  const fetchOriginal = globalThis.fetch;
  const controller = new AbortController();
  let uploaded = 0;
  try {
    if (interrupt)
      globalThis.fetch = async (req, opt) => {
        const u = new URL(req.url || req);
        assert.equal(u.origin, url);
        assert.equal(opt?.method, "PUT");
        assert(u.pathname.startsWith("/api/artifacts/"));
        controller.signal.throwIfAborted();
        const res = await fetchOriginal(req, { ...opt, redirect: "error" });
        assert(res.ok);
        if (++uploaded === 1) controller.abort();
        return res;
      };
    const send = () =>
      installRelease({
        url,
        key,
        directory: to,
        installationId: slug,
        signal: controller.signal,
      });
    if (interrupt) {
      await assert.rejects(send);
      assert.equal(uploaded, 1);
      assert(controller.signal.aborted);
    } else {
      const res = await send();
      assert(res.ok, "Installation status " + res.status);
    }
  } finally {
    globalThis.fetch = fetchOriginal;
  }
  await check(interrupt ? from : to);
  console.log(
    interrupt ? "Interrupted after an artifact" : "Activated",
    releases.get(to).releaseId,
    instance,
  );
}
async function visit(folder, engine, fn) {
  await check(folder);
  const browser = await engine.launch();
  try {
    const { f } = await open(browser, slug, releases.get(folder).releaseId);
    await f.waitForFunction(() => typeof window.linkarooie?.api === "function");
    const call = (m, input = {}) =>
      f.evaluate(
        ([method, data]) => window.linkarooie.api(method, data),
        [m, input],
      );
    await fn(f, call);
  } finally {
    await browser.close();
  }
}
const handle = "recovery" + Date.now();
let saved, version;
async function confirm(folder, engine) {
  await visit(folder, engine, async (f, call) => {
    const own = await call("loadProfile");
    assert.deepEqual(own, saved);
    await f.fill("#lk-find input", handle);
    await f.press("#lk-find input", "Enter");
    const root = f.locator("dialog[open] .lk-reader");
    await root.locator("[data-gallery-id]").first().waitFor();
    assert.match(await root.innerText(), /Concert 0/);
    assert.doesNotMatch(await root.innerText(), /Concert [12]/);
    assert.equal(
      await root.locator("[data-gallery-id] a").count(),
      folder === current ? 2 : 0,
    );
    console.log(
      engine.name(),
      releases.get(folder).releaseId,
      "draft, visibility and reader verified",
    );
  });
}
if ((await installations()).length === 0) {
  const initial = await installRelease({
    url,
    key,
    directory: previous,
    installationId: slug,
  });
  assert(initial.ok);
}
await visit(previous, chromium, async (f, call) => {
  const before = await call("loadProfile");
  assert(before.status === 200 && !before.profile && !before.shownHandle);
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
  const save = await call("saveProfile", { profile, version: before.version });
  assert.equal(save.status, 200);
  version = save.version;
  const shown = await call("showProfile", { version });
  assert.equal(shown.status, 200);
  version = shown.version;
  saved = await call("loadProfile");
  assert.equal(saved.shownHandle, handle);
  assert.equal(saved.version, version);
  assert.deepEqual(saved.profile.cards, profile.cards);
});
await confirm(previous, chromium);
await change(previous, current, true);
await confirm(previous, webkit);
await change(previous, current);
await confirm(current, chromium);
await change(current, previous);
await confirm(previous, webkit);
await change(previous, current);
await confirm(current, webkit);
await visit(current, chromium, async (f, call) => {
  assert.deepEqual(await call("loadProfile"), saved);
  const hidden = await call("hideProfile", { version });
  assert.equal(hidden.status, 200);
  assert.equal(
    (await call("clearProfile", { version: hidden.version })).status,
    200,
  );
  const empty = await call("loadProfile");
  assert(empty.status === 200 && !empty.profile && !empty.shownHandle);
});
console.log(
  "PASS interrupted update, upgrade, rollback, reapply and fixture removal",
);
