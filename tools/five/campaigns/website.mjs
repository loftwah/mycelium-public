import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
const read = (n) => readFileSync(n, "utf8");
const dirs = process.argv.slice(2);
assert(dirs.length);
const files = readdirSync("public").filter((x) => x.endsWith(".json"));
assert.equal(files.length, 18);
for (const file of files) {
  const rec = JSON.parse(read("public/" + file));
  const res = await fetch(
    "https://composer.loftwah.com/share/campaigns/" +
      rec.campaign +
      "?placement=" +
      rec.placement,
    { redirect: "error" },
  );
  assert.equal(res.status, 200);
  const page = await res.text();
  const assets = [
    ...page.matchAll(/href="data:[^,]+,([^"]+)"[^>]*download="([^"]+)"/g),
  ].map((m) => [m[2], decodeURIComponent(m[1])]);
  for (const dir of dirs) {
    const name = file.replace(".json", "-draft.txt");
    assert.equal(read(dir + "/" + name), assets.find(([k]) => k === name)[1]);
    const record = file.replace(".json", "-links.json");
    assert.deepEqual(JSON.parse(read(dir + "/" + record)), rec);
    assert.equal(
      read(dir + "/" + record),
      assets.find(([k]) => k === record)[1],
    );
    const qr = rec.campaign + "-qr-links.json";
    assert.deepEqual(
      JSON.parse(read(dir + "/" + qr)),
      JSON.parse(assets.find(([k]) => k === qr)[1]),
    );
    for (const suffix of ["slide", "handout"]) {
      const image = rec.campaign + "-" + suffix + "-qr.svg";
      assert.equal(
        read(dir + "/" + image),
        assets.find(([k]) => k === image)[1],
      );
    }
  }
  console.log("PASS", file, "published draft, record, QR links, SVG files");
}
const test = async (path, status) => {
  const r = await fetch("https://composer.loftwah.com/c/" + path, {
    redirect: "manual",
  });
  assert.equal(r.status, status);
  console.log("PASS", path, r.status);
};
await test("build-break/bluesky/" + "0".repeat(32), 410);
await test("build-break/wrong/" + "0".repeat(32), 404);
