// Run only against a fresh, disposable owner account on the recovery host.
import { chromium, webkit, installations, open } from "./trial-host.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const target = JSON.parse(
  readFileSync(new URL("./recovery.json", import.meta.url)),
).Spin;
const spin = (await installations()).find(
  (r) => r.installationId === "maestro-spin",
);
assert.equal(spin.appId, target.appId);
assert.equal(spin.release.artifact.artifactDigest, target.digest);
const browsers = [];
async function launch(engine) {
  const b = await engine.launch();
  browsers.push(b);
  const touch = engine === webkit;
  const { page, f } = await open(
    b,
    spin.installationId,
    spin.release.releaseId,
    touch,
  );
  const state = () =>
    f.evaluate(() => window.callSpin("readBeats", { op: "state" }));
  const press = (el) => (touch ? el.first().tap() : el.first().click());
  await press(f.locator("[data-open-deck]"));
  await press(f.locator("#sp16[open] [data-view=beats]"));
  const root = f.locator("#sp16"),
    panel = root.locator("#sp-session-warning");
  await panel.waitFor();
  const button = (name) =>
    press(panel.getByRole("button", { name, exact: true }));
  const saved = (name) =>
    root
      .locator("#sp-saved option")
      .filter({ hasText: name })
      .first()
      .waitFor({ state: "attached" });
  return { state, f, root, panel, button, saved, press, page };
}
try {
  const a = await launch(chromium);
  const initial = await a.state();
  assert.equal(initial.revision, 0, "Use an empty disposable account.");
  assert.equal(initial.enabled, false);
  const titles = ["Rehearsal A", "Rehearsal B"];
  for (const title of titles) {
    await a.root.locator("#sp-name").fill(title);
    await a.press(a.root.locator('[data-do="save"]'));
    await a.saved(title);
  }
  await a.f.evaluate(() => {
    const original = window.callSpin;
    let committed = false;
    window.restoreCopy = () => {
      window.callSpin = original;
    };
    window.callSpin = async (method, input) => {
      if (
        method === "writeBeats" &&
        committed &&
        ["put", "pause"].includes(input.op)
      )
        throw Error("Simulated disconnect");
      const result = await original(method, input);
      if (input.op === "commit" && result.status === 200) committed = true;
      return result;
    };
  });
  const enable = async () => {
    await a.button("Use account storage");
    await a.button("Save to my account");
  };
  await enable();
  await a.panel.getByText(/Simulated disconnect/).waitFor();
  const interrupted = await a.state();
  assert.equal(interrupted.enabled, false);
  assert.equal(interrupted.revision, 2);
  const visitor = await launch(webkit);
  assert.equal((await visitor.state()).enabled, false);
  assert.equal(
    await visitor.root
      .locator("#sp-saved option")
      .filter({ hasText: titles[0] })
      .count(),
    0,
  );
  await visitor.page.close();
  console.log("PASS no partial library visible to a fresh session");
  await a.f.evaluate(() => window.restoreCopy());
  for (const title of titles) await a.saved(title);
  await enable();
  await a.panel.getByText("Pause saving").waitFor();
  assert.equal((await a.state()).enabled, true);
  await a.page.close();
  const receiver = await launch(webkit);
  for (const title of titles) await receiver.saved(title);
  console.log("PASS retry restored both named beats in WebKit");
} finally {
  await Promise.all(browsers.map((b) => b.close()));
}
