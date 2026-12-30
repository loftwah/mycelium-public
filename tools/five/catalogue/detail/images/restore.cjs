// Disposable Oyster with the two public Maestro comparison fixtures only.
const { chromium } = require("playwright"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const rid = JSON.parse(
  fs.readFileSync(process.argv[2] + "/share/local.log"),
).active;
const ids = ["composer-media-studio", "woodhouse-art-1326"];
(async () => {
  const browser = await chromium.launch();
  try {
    const { page, f, call } = await require(process.env.SHARE_HOST).open(
      browser,
      rid,
    );
    assert.equal(new URL(page.url()).hostname, "127.0.0.1");
    page.setDefaultTimeout(11000);
    await f.click("#see-archive");
    await f.click("#detail-restore summary");
    const section = f.locator("#detail-restore");
    const files = ids.map((id) => ({
      name: id + ".preview",
      mimeType: "application/octet-stream",
      buffer: fs.readFileSync(process.argv[3] + "/" + id + ".preview"),
    }));
    await section
      .locator("input")
      .setInputFiles([
        ...files,
        {
          name: "wrong.jpg",
          mimeType: "image/jpeg",
          buffer: Buffer.from("wrong photo"),
        },
      ]);
    for (let run = 0; run < 2; run++) {
      const writes = [];
      const collect = (req) => {
        if (req.url().includes("/methods/installDetailPart")) writes.push(1);
      };
      page.on("request", collect);
      await section
        .getByRole("button", { name: "Restore selected previews" })
        .click();
      await f.waitForFunction(
        () =>
          document.querySelector("#detail-restore button").disabled === false,
      );
      page.off("request", collect);
      const message = await section.locator("output").textContent();
      console.log(message, writes.length);
      assert.match(message, /2 ready. 1 unmatched/);
      assert(
        run === 0
          ? writes.length === 0 || writes.length === 8
          : writes.length === 0,
      );
    }
    for (const [i, id] of ids.entries()) {
      const bytes = [];
      for (let index = 0; index * 45000 < files[i].buffer.length; index++) {
        const r = await call("readDetailPart", { id, index });
        assert.equal(r.status, 200);
        bytes.push(Buffer.from(r.bytes, "base64"));
      }
      assert.deepEqual(Buffer.concat(bytes), files[i].buffer);
    }
    console.log(
      "PASS owner restore, wrong file excluded, repeat and exact reads",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.stack.slice(0, 550));
  process.exitCode = 1;
});
