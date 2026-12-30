import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium, webkit, open, installations } from "./trial-host.mjs";
import shareHost from "./preview-host.cjs";
const [pack] = process.argv.slice(2);
const pins = JSON.parse(
  readFileSync(new URL("./recovery.json", import.meta.url)),
);
const rows = JSON.parse(
  readFileSync(new URL("../catalogue/previews.json", import.meta.url)),
);
const target = "woodhouse-art-1326",
  other = "woodhouse-art-1320";
const ids = ["cloudflare-cost-audit-cover", target, "bogan-hustler-game-cover"];
const apps = await installations();
const app = (name) => {
  const a = apps.find(
    (r) => r.installationId === "maestro-" + name.toLowerCase(),
  );
  assert.equal(a.appId, pins[name].appId);
  assert.equal(a.release.artifact.artifactDigest, pins[name].digest);
  return a.release.releaseId;
};
const browsers = [];
async function start(engine) {
  const b = await engine.launch();
  browsers.push(b);
  return b;
}
async function invite(b, touch) {
  const { page, f } = await open(b, "maestro-spin", app("Spin"), touch);
  if (touch) await page.setViewportSize({ width: 390, height: 844 });
  await f.waitForFunction(() => typeof window.withBoardPictures === "function");
  const board = await f.evaluate(
    (ids) => window.makeMaestroBoard(ids, true),
    ids,
  );
  await f.evaluate(
    (ids) =>
      window.receiveSpinBoard([
        { key: "board", value: ids.join(",") },
        { key: "mode", value: "slots" },
      ]),
    ids,
  );
  assert.match(
    await f.locator("#board-status").textContent(),
    /Pick 2 .*woodhouse-art-1326/,
  );
  const l = (k) => f.locator("[data-" + k + "]");
  const click = (element) => (touch ? element.tap() : element.click());
  await click(l("edit-choices"));
  await click(f.locator(".unfinished-wheel summary").first());
  const first = l("control=label").first();
  await first.fill("Keep this draft");
  const check = () => click(l("invite-check"));
  await l("invite-url").fill(board.spinUrl);
  const note = l("draft-note");
  const unchanged = async () => {
    assert.equal(await first.inputValue(), "Keep this draft");
    assert.equal(await l("invite-url").inputValue(), board.spinUrl);
  };
  await f.evaluate(() => {
    window.realPart = window.fetchBoardPart;
    window.fetchBoardPart = async () => ({ status: 403 });
  });
  await check();
  await note.filter({ hasText: /needs permission/ }).waitFor();
  assert(!(await l("draft-apply").isVisible()));
  await unchanged();
  await f.evaluate(() => {
    window.fetchBoardPart = window.realPart;
  });
  await check();
  await note.filter({ hasText: "Restore gallery previews" }).waitFor();
  const text = await note.textContent();
  assert(
    text.includes("Pick 2 · " + board.pieces[1].title + " (" + target + ")"),
  );
  assert(!text.includes("permission"));
  assert(!(await l("draft-apply").isVisible()));
  await unchanged();
  console.log(
    "PASS missing pick, permission distinction and draft preservation",
    b.browserType().name(),
  );
  return async () => {
    await page.bringToFront();
    await check();
    await l("draft-apply").waitFor();
    const list = l("draft-review").locator("li");
    assert.equal(await list.count(), ids.length);
    for (const [i, id] of ids.entries()) {
      assert((await list.nth(i).textContent()).includes(id));
      assert(
        await list
          .nth(i)
          .locator("img")
          .evaluate((img) => img.naturalWidth > 0),
      );
    }
    await unchanged();
    console.log(
      "PASS reviewed same link in order without applying",
      b.browserType().name(),
    );
  };
}
try {
  const b = await start(chromium);
  const { f, call, page } = await shareHost.open(b, app("Share"));
  const flags = async () => {
    const r = await call("archiveImages", {});
    assert.equal(r.status, 200);
    return r.previews;
  };
  const before = await flags();
  assert(
    !before.includes("1"),
    "Use a disposable host without installed previews",
  );
  const retry = [
    await invite(b, false),
    await invite(await start(webkit), true),
  ];
  await page.bringToFront();
  const panel = f.locator("#preview-restore");
  await panel.locator("summary").click();
  const picker = panel.locator("input[type=file]"),
    field = panel.locator("input[type=text]"),
    output = panel.locator("output");
  const repair = panel.getByRole("button", {
    name: "Repair preview",
    exact: true,
  });
  const corrupt = readFileSync(pack);
  corrupt[corrupt.length - 1] ^= 1;
  await picker.setInputFiles({
    name: "broken.share-previews",
    mimeType: "application/octet-stream",
    buffer: corrupt,
  });
  await output.filter({ hasText: "could not be verified" }).waitFor();
  await field.fill(target);
  assert(await repair.isDisabled());
  await picker.setInputFiles(pack);
  await output.filter({ hasText: "2 verified" }).waitFor();
  await field.fill("not-in-pack");
  await repair.click();
  await output.filter({ hasText: "isn’t in the selected pack" }).waitFor();
  assert.equal(await flags(), before);
  await field.fill(target);
  await repair.click();
  await output.filter({ hasText: "Verified " + target }).waitFor();
  const expected = rows.map((row) => (row.id === target ? "1" : "0")).join("");
  assert.equal(await flags(), expected);
  console.log("PASS invalid pack, unknown ID, exact one-image restore");
  for (const check of retry) await check();
  await page.bringToFront();
  await f.evaluate(() => {
    const real = window.callShare;
    window.writes = [];
    window.failRead = true;
    window.callShare = async (m, p) => {
      if (m === "installArchivePart") window.writes.push(p.digest);
      if (m === "archivePart" && window.failRead) return { status: 404 };
      return real(m, p);
    };
  });
  await repair.click();
  await output
    .filter({ hasText: "Couldn’t verify the saved preview" })
    .waitFor();
  await f.evaluate(() => {
    window.failRead = false;
  });
  await repair.click();
  await output.filter({ hasText: "Verified " + target }).waitFor();
  const row = rows.find((x) => x.id === target);
  assert.deepEqual(
    await f.evaluate(() => window.writes),
    Array(2 * row.hashes.length).fill(row.sha),
  );
  assert.equal(await flags(), expected);
  await field.fill("");
  await panel
    .getByRole("button", { name: "Restore previews", exact: true })
    .click();
  await output.filter({ hasText: "2 previews ready" }).waitFor();
  assert.equal(
    await flags(),
    rows.map((row) => ([target, other].includes(row.id) ? "1" : "0")).join(""),
  );
  console.log(
    "PASS complete row rechecked, failed read blocked success, retry and bulk resume",
  );
} finally {
  await Promise.all(browsers.map((b) => b.close()));
}
