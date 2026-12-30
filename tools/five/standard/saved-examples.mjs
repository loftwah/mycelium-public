import { open as visit, chromium } from "./trial-host.mjs";
import { installations } from "./trial-host.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
import path from "node:path";
import { createHash } from "node:crypto";
process.umask(0o077);
const out = fs.mkdtempSync("checks-"),
  read = (p) => fs.readFileSync(p),
  json = (p) => JSON.parse(read(p));
console.log("Saved examples in", out);
const b = await chromium.launch();
try {
  const rows = await installations();
  const pinned = json(new URL("./recovery.json", import.meta.url));
  const ids = {
    spin: "Spin",
    share: "Share",
    profile: "Linkarooie",
    paperwork: "Paperwork",
    ldraw: "LDraw",
  };
  assert.deepEqual(
    rows.map((r) => r.installationId).sort(),
    Object.keys(ids)
      .map((x) => "maestro-" + x)
      .sort(),
  );
  for (const r of rows) {
    const app = r.installationId.slice(8);
    assert.equal(r.appId, pinned[ids[app]].appId);
    assert.equal(r.release.artifact.artifactDigest, pinned[ids[app]].digest);
    const { page, f } = await visit(b, r.installationId, r.release.releaseId);
    assert.equal(
      new URL(f.url()).pathname,
      "/ui/" + r.installationId + "/" + r.release.releaseId + "/",
    );
    page.setDefaultTimeout(6500);
    const el = (s) => f.locator(s);
    const download = async (button, name) => {
      const [d] = await Promise.all([
        page.waitForEvent("download"),
        button.click(),
      ]);
      const target = path.join(out, name);
      await d.saveAs(target);
      console.log("Saved", name, fs.statSync(target).size);
      return target;
    };
    const shot = async (tag = "") => {
      await page.screenshot({ path: path.join(out, app + tag + ".png") });
    };
    console.log("Opened", app, r.release.releaseId);
    try {
      if (app === "spin") {
        for (const file of ["spin-result.json", "reels-result.json"]) {
          const source = json("input/" + file),
            choice = source.config.entries[source.winner];
          await el("#local-open").setInputFiles("input/" + file);
          await page.waitForTimeout(850);
          const label = await el("[data-result]").first().textContent();
          console.log("Result", file, label);
          assert(label.includes(choice));
          await shot("-" + file.slice(0, -5));
        }
      }
      if (app === "profile") {
        await el("#profile-draft summary").click();
        await el("#profile-draft [type=file]").setInputFiles(
          "input/profile-settings.json",
        );
        await f.waitForFunction(() =>
          document
            .querySelector("#profile-title")
            .innerText.includes("River Example"),
        );
        const result = await download(
          el("#export-profile"),
          "profile-settings.json",
        );
        assert.deepEqual(json(result), json("input/profile-settings.json"));
        await el("#profile-draft summary").click();
        await el("#gallery-search").fill("LoftwahFM");
        await page.waitForTimeout(500);
        assert((await el("body").innerText()).includes("LoftwahFM"));
        await shot();
      }

      if (app === "share") {
        await el("#see-archive").click();
        const open = f.getByLabel("Shortlist file", { exact: true });
        await open.setInputFiles("input/shortlist.json");
        await f
          .getByText(/Older shortlist/)
          .first()
          .waitFor();
        await f.getByRole("button", { name: "Review current" }).first().click();
        await f
          .getByText(/Original · SHA-256 matches/)
          .first()
          .waitFor();
        const image = await download(el("#download-image"), "poster.jpg");
        assert.equal(
          createHash("sha256").update(read(image)).digest("hex"),
          "eb3deecfac2a8d0ec3d1b8683ad198f2901fef91e42b7986070ebcbf484080ea",
        );
        await el("#add-pick").click();
        const list = await download(el("#save-list"), "shortlist-v2.json");
        assert.equal(
          json(list).records[0].id,
          json("input/shortlist.json").ids[0],
        );
        assert.equal(
          json(list).records[0].revision,
          "f8b81526c27a203e019b2d71d596bafed1e52b1bb743770a9ec5f6d9e5ed3edd",
        );
        await open.setInputFiles(list);
        await f
          .getByText(/Same catalogue.*1 matched/)
          .first()
          .waitFor();
      }
      if (app === "paperwork") {
        await el("#pdf-file").setInputFiles("input/saved.pdf");
        const field = el("[data-field=full_name]");
        await field.waitFor();
        assert.equal(await field.inputValue(), "River Example");
        await field.fill("Moss Example");
        await field.press("Tab");
        const pdf = await download(el("#save"), "updated.pdf");
        await field.fill("Temporary edit");
        await field.press("Tab");
        await el("#pdf-file").setInputFiles(pdf);
        await page.waitForTimeout(1800);
        assert.equal(await field.inputValue(), "Moss Example");
        await shot();
      }
      if (app === "ldraw") {
        await el("canvas").last().waitFor();
        await el("#open-draft:enabled").waitFor({ state: "attached" });
        const [picker] = await Promise.all([
          page.waitForEvent("filechooser"),
          f.getByRole("button", { name: "Open", exact: true }).click(),
        ]);
        await picker.setFiles("input/saved.excalidraw");
        await f
          .getByRole("button", { name: "Open drawing", exact: true })
          .click();
        await page.waitForTimeout(1600);
        let more = f.getByRole("button", { name: "More", exact: true });
        if (await more.isVisible()) await more.click();
        const saved = await download(
          el('[aria-keyshortcuts="Meta+S Control+S"]'),
          "roundtrip.excalidraw",
        );
        const original = json("input/saved.excalidraw"),
          current = json(saved);
        const normalise = (d) =>
          d.elements.map((e) => ({
            ...e,
            boundElements: e.boundElements ?? [],
          }));
        assert.deepEqual(normalise(current), normalise(original));
        await shot();
      }
      console.log("PASS", app);
    } catch (e) {
      await shot("-fail");
      console.log("FAIL", app, String(e).slice(0, 360));
      process.exitCode = 1;
    }
    await page.close();
  }
} finally {
  await b.close();
}
