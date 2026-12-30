// Disposable local installation only. Refuse any pre-existing work.
const fs = require("node:fs");
const { gzipSync } = require("node:zlib");
const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const rid = JSON.parse(fs.readFileSync(process.argv[2])).active;
const reference = JSON.parse(
  fs.readFileSync(__dirname + "/../examples/architecture-bound.excalidraw"),
);
const pack = (d) => gzipSync(JSON.stringify(d)).toString("base64");
const previous = {
  ...reference,
  elements: reference.elements.map((e) => ({ ...e, x: e.x + 40 })),
};
async function test(engine) {
  const b = await engine.launch();
  try {
    const open = async () => {
      const x = await require(process.env.LDRAW_HOST).open(b, rid);
      assert.equal(new URL(x.page.url()).hostname, "127.0.0.1");
      await x.f.locator("#open-draft:enabled").waitFor({ state: "attached" });
      return x;
    };
    const first = await open(),
      call = first.call;
    const initial = await call("openDrawing", { previous: false });
    assert(
      initial.status === 200 &&
        !initial.data &&
        !initial.pending &&
        !initial.previous,
    );
    let version = initial.version;
    const saved = [];
    for (const scene of [previous, reference]) {
      const data = pack(scene);
      const reply = await call("saveDrawing", { version, data });
      assert.equal(reply.status, 200);
      version++;
      assert.equal(reply.version, version);
      saved.push(data);
    }
    const transfer = crypto.randomUUID();
    const part = await call("saveDrawing", {
      action: "part",
      transfer,
      version,
      total: 2,
      index: 0,
      data: "A".repeat(60000),
    });
    assert.equal(part.status, 200);
    await first.page.close();
    const { page, f, call: run } = await open();
    const activate = (name) =>
      f.getByRole("button", { name, exact: true }).press("Enter");
    const dialog = () => f.locator("#open-draft").press("Enter");
    const download = async (fn) => {
      const [dl] = await Promise.all([page.waitForEvent("download"), fn()]);
      return JSON.parse(fs.readFileSync(await dl.path()));
    };
    const editable = () =>
      download(() =>
        f.locator('[aria-keyshortcuts="Meta+S Control+S"]').press("Enter"),
      );
    const before = await editable();
    assert.equal(before.elements.length, 45);
    await dialog();
    await activate("Discard unfinished upload");
    await activate("Cancel");
    assert.equal(
      (await run("openDrawing", { previous: false })).unfinished.transfer,
      transfer,
    );
    if (engine === webkit)
      await f.evaluate(() => {
        const real = window.drawingMethod;
        window.drawingMethod = async (name, payload) => {
          const result = await real(name, payload);
          if (payload.action === "discard") {
            window.dropped = true;
            throw Error("lost reply");
          }
          return result;
        };
      });
    await activate("Discard unfinished upload");
    await activate("Discard upload");
    await f.getByText(/Unfinished upload cleared/).waitFor();
    if (engine === webkit) assert(await f.evaluate(() => window.dropped));
    const prior = await download(() => activate("Download previous"));
    assert.deepEqual(prior.elements, previous.elements);
    assert.deepEqual(prior.files, previous.files);
    await activate("Close");
    const compare = (doc) => {
      assert.deepEqual(doc.elements, before.elements);
      assert.deepEqual(doc.files, before.files);
    };
    compare(await editable());
    await page.close();
    const again = await open();
    const current = await again.call("openDrawing", { previous: false });
    assert(
      !current.pending &&
        !current.unfinished &&
        current.data === saved[1] &&
        current.version === version,
    );
    assert.equal(
      (await again.call("openDrawing", { previous: true })).data,
      saved[0],
    );
    const [dl] = await Promise.all([
      again.page.waitForEvent("download"),
      again.f.locator('[aria-keyshortcuts="Meta+S Control+S"]').press("Enter"),
    ]);
    compare(JSON.parse(fs.readFileSync(await dl.path())));
    const begin = async () => {
      const transfer = crypto.randomUUID();
      const reply = await again.call("saveDrawing", {
        action: "part",
        transfer,
        version,
        total: 2,
        index: 0,
        data: "B".repeat(60000),
      });
      assert.equal(reply.status, 200);
      return transfer;
    };
    await begin();
    const stale = await open();
    await stale.f.locator("#open-draft").press("Enter");
    const press = (name) =>
      stale.f.getByRole("button", { name, exact: true }).press("Enter");
    await press("Discard unfinished upload");
    const newest = await begin();
    await press("Discard upload");
    await stale.f.getByText(/Another tab changed the draft/).waitFor();
    const protectedState = await again.call("openDrawing", { previous: false });
    assert.equal(protectedState.unfinished.transfer, newest);
    assert.equal(protectedState.data, saved[1]);
    assert.equal(
      (await again.call("openDrawing", { previous: true })).data,
      saved[0],
    );
    await stale.page.close();
    console.log(
      "PASS",
      engine.name(),
      "second window kept replacement upload and both completed drawings",
    );
    assert.equal((await again.call("clearDrawing", { version })).status, 200);
    console.log(
      "PASS",
      engine.name(),
      rid,
      "cancel, discard, both saved versions, canvas, reopen",
      engine === webkit ? "lost response" : "normal response",
    );
  } finally {
    await b.close();
  }
}
(async () => {
  for (const engine of [chromium, webkit]) await test(engine);
})().catch((error) => {
  console.error(error.stack.slice(0, 520));
  process.exitCode = 1;
});
