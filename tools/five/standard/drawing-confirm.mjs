import { gunzipSync, gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { chromium, webkit, open, installations } from "./trial-host.mjs";
const slug = "maestro-ldraw";
const id = (await installations()).find((r) => r.installationId === slug)
  .release.releaseId;
for (const engine of [chromium, webkit]) {
  for (const large of [false, true]) {
    const b = await engine.launch();
    try {
      const { page, f } = await open(b, slug, id, engine === webkit);
      const press = async (l) => (engine === webkit ? l.tap() : l.click());
      const button = (name) => f.getByRole("button", { name, exact: true });
      const state = () =>
        f.evaluate(() =>
          window.drawingMethod("openDrawing", { previous: false }),
        );
      await f.locator("#open-draft:enabled").waitFor({ state: "attached" });
      const before = await state();
      assert(
        before.status === 200 &&
          !before.data &&
          !before.pending &&
          !before.previous,
        "Use an empty disposable account",
      );
      const [picker] = await Promise.all([
        page.waitForEvent("filechooser"),
        press(button("Open")),
      ]);
      const fixture = JSON.parse(readFileSync("input/saved.excalidraw"));
      if (large)
        fixture.elements[0].customData = {
          note: randomBytes(96000).toString("base64"),
        };
      await picker.setFiles({
        name: "saved.excalidraw",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(fixture)),
      });
      await press(button("Open drawing"));
      await page.waitForTimeout(1600);
      if (await button("More").isVisible()) await press(button("More"));
      await press(f.locator("#open-draft"));
      await f.evaluate(() => {
        const call = window.drawingMethod;
        window.drawingMethod = async (m, p) => {
          if (p.action === "part") return call(m, p);
          if (m === "openDrawing") window.drawingMethod = call;
          throw Error("Offline");
        };
      });
      await press(button("Save to Oyster"));
      await f.getByText("Save not confirmed", { exact: false }).waitFor();
      assert.equal((await state()).version, before.version);
      await f.evaluate(() => {
        const call = window.drawingMethod;
        window.drawingMethod = async (m, p) => {
          const x = await call(m, p);
          if (m === "saveDrawing" && p.action !== "part" && x.status === 200) {
            window.drawingMethod = call;
            throw Error("Lost response");
          }
          return x;
        };
      });
      await press(button("Save to Oyster"));
      await f.waitForFunction(
        () => !document.querySelector("#drawing-draft button:disabled"),
      );
      const saved = await state();
      const status = await f
        .locator("#drawing-draft [role=status]")
        .innerText();
      console.log(engine.name(), id, saved.version, status);
      assert.equal(saved.version, before.version + 1);
      assert(saved.data);
      assert.match(
        status,
        new RegExp("Saved version " + saved.version + "\\."),
      );
      const bytes = async (x, previous) => {
        let data = x.data;
        for (let index = 1; index < x.total; index++) {
          const next = await f.evaluate(
            (p) => window.drawingMethod("openDrawing", p),
            { index, version: x.version, previous },
          );
          assert.equal(next.status, 200);
          data += next.data;
        }
        return data;
      };
      assert.equal(!!saved.total, large);
      const original = await bytes(saved, false);
      const scene = JSON.parse(gunzipSync(Buffer.from(original, "base64")));
      if (large)
        assert(
          scene.elements[0].customData.note ===
            fixture.elements[0].customData.note,
        );
      assert.equal(scene.elements[0].id, "X_8PRRdV4zCUrnbI7EnL1");
      assert(!saved.previous);
      await press(button("Save to Oyster"));
      await f.waitForFunction(
        () => !document.querySelector("#drawing-draft button:disabled"),
      );
      const second = await state();
      assert.equal(second.version, saved.version + 1);
      const prev = await f.evaluate(() =>
        window.drawingMethod("openDrawing", { previous: true }),
      );
      assert((await bytes(prev, true)) === original);
      delete scene.elements[0].customData;
      scene.elements[0].x += 100;
      const other = gzipSync(JSON.stringify(scene)).toString("base64");
      await f.evaluate((data) => {
        const call = window.drawingMethod;
        window.drawingMethod = async (m, p) => {
          if (m !== "saveDrawing") return call(m, p);
          window.drawingMethod = call;
          await call(m, { version: p.version, data });
          throw Error("Another editor saved a different drawing");
        };
      }, other);
      await press(button("Save to Oyster"));
      await f.getByText("Another tab changed", { exact: false }).waitFor();
      assert.equal(await button("Save to Oyster").count(), 0);
      const changed = await state();
      assert(changed.data === other && changed.version === second.version + 1);
      const cleared = await f.evaluate(
        (version) => window.drawingMethod("clearDrawing", { version }),
        changed.version,
      );
      assert.equal(cleared.status, 200);
      console.log(
        engine.name(),
        "previous copy, competing edit and cleanup passed",
      );
    } finally {
      await b.close();
    }
  }
}
