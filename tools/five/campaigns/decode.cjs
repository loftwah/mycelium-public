const fs = require("node:fs"),
  assert = require("node:assert/strict");
const jsQR = require("jsqr"),
  { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route("**/*", (r) => r.abort());
    for (const dir of process.argv.slice(2)) {
      let count = 0;
      for (const p of fs
        .readdirSync(dir)
        .filter((x) => x.endsWith("-qr-links.json"))) {
        const meta = JSON.parse(fs.readFileSync(dir + "/" + p));
        for (const { name, link, kind } of meta.placements) {
          const url = new URL(link);
          assert.equal(url.searchParams.get("utm_source"), kind);
          assert.equal(
            url.searchParams.get("utm_content"),
            kind + "-" + meta.revision.slice(0, 16),
          );
          for (const ext of ["svg", "png"]) {
            const data = fs.readFileSync(dir + "/" + name + "." + ext);
            const pixels = await page.evaluate(
              async (src) => {
                const img = new Image();
                img.src = src;
                await img.decode();
                if (img.width < 1200 || img.width !== img.height)
                  throw Error("wrong size");
                const canvas = document.createElement("canvas");
                canvas.width = canvas.height = 600;
                canvas.getContext("2d").drawImage(img, 0, 0, 600, 600);
                return canvas.toDataURL().split(",")[1];
              },
              "data:image/" +
                (ext === "svg" ? "svg+xml" : "png") +
                ";base64," +
                data.toString("base64"),
            );
            const img = require("pngjs").PNG.sync.read(
              Buffer.from(pixels, "base64"),
            );
            const decoded = jsQR(
              new Uint8ClampedArray(img.data),
              img.width,
              img.height,
            );
            assert.equal(decoded?.data, link, name + "." + ext);
            count++;
          }
        }
      }
      assert.equal(count, 24);
      console.log("PASS", dir, count, "QR images decoded");
    }
  } finally {
    await browser.close();
  }
})();
