// Use real browser downloads. Never persist a checkpoint code with the file.
const assert = require("node:assert/strict");
const fs = require("node:fs");
module.exports = async function series({
  from,
  to,
  source,
  decoy,
  edit = false,
  legacy = false,
  stale = false,
}) {
  const button = (p, id) => p.locator("#" + id);
  const load = async (p, file, rounds) => {
    await p.setInputFiles("#board-file", {
      name: "board.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(file)),
    });
    await p.waitForSelector("#board-review[open]");
    if (rounds && !legacy) {
      const options = await p
        .locator("#board-rounds option")
        .evaluateAll((rows) => rows.map((x) => Number(x.value)));
      assert.deepEqual(options, [1, 3, 5, 7, 0, 9, 11, 13, 15, 17, 19, 21]);
      await p.selectOption("#board-rounds", "3");
      assert(
        await button(p, "board-review").evaluate(
          (el) => el.scrollWidth <= el.clientWidth + 1,
        ),
      );
    }
    await p.click("#board-apply");
    await p.getByText(/Board loaded/).waitFor();
    if (rounds && legacy) await p.selectOption("select[name=bestOf]", "3");
  };
  const download = async (p, id) => {
    const [d] = await Promise.all([
      p.waitForEvent("download"),
      button(p, id).click(),
    ]);
    return fs.readFileSync(await d.path());
  };
  await load(from, source.file, true);
  if (edit) {
    await from.click("[data-edit-choices]");
    await from
      .locator("[data-choices-list] input[type=text]")
      .first()
      .fill("Edited entry");
    await from.click("[data-editor-done]");
  }
  await from.click("[data-spin-now]");
  await button(from, "checkpoint").getByText("Save series").waitFor();
  const first = await from.textContent("[data-commitment]");
  assert(first);
  await from.click("#checkpoint");
  if (!legacy)
    assert.equal(
      (await from.innerText("#checkpoint-note")).includes("Share references"),
      !edit,
    );
  const file = await download(from, "confirm-transfer");
  await from.waitForSelector("#checkpoint-key:enabled");
  const code = await from.inputValue("#checkpoint-key");
  assert(
    code.length === 43 &&
      !file.includes(code) &&
      source.pieces.every((x) => !file.includes(x.id)),
  );
  await from.click("#dismiss");
  await from.waitForFunction(
    () => !document.querySelector("#checkpoint-key").value,
  );
  await from.context().close();
  await load(to, decoy.file, false);
  if (stale) {
    // Simulate a newer archive where the saved references are no longer present.
    await to.evaluate(() => {
      window.resolveMaestroBoard = () => {
        throw Error("unavailable");
      };
    });
  }
  await to.click("#checkpoint");
  await to.setInputFiles("#checkpoint-file", {
    name: "saved.spin",
    mimeType: "application/json",
    buffer: file,
  });
  await to.fill("#checkpoint-code", code);
  await to.click("#confirm-transfer");
  await to.waitForFunction(
    (value) =>
      document.querySelector("[data-commitment]").textContent === value,
    first,
  );
  if (source.file.pictures && !stale && !edit) {
    const pictures = await to
      .locator("[data-board-piece] img")
      .evaluateAll(async (images) => {
        await Promise.all(images.map((img) => img.decode()));
        return images.map((img) => img.src.split(",")[1]);
      });
    assert.equal(pictures.length, source.file.pictures.length);
    pictures.forEach((bytes, i) => assert(bytes === source.file.pictures[i]));
  }
  if (stale)
    assert.match(await to.innerText("#board-status"), /could not be matched/);
  await to.click("[data-auto]");
  await to.waitForSelector("#local-save:enabled");
  const result = JSON.parse(await download(to, "local-save"));
  const { verifySpin } =
    await import("../spin/upstream/src/lib/spin-protocol.mjs");
  assert(await verifySpin(result));
  assert.equal(result.config.bestOf, 3);
  assert.equal(result.commitment, first);
  const winner = button(to, "board-winner");
  if (edit || legacy || stale) {
    assert(!(await winner.isVisible()));
    assert(!(await winner.getAttribute("data-artwork-id")));
  } else {
    const record = source.pieces[result.winner];
    await winner.waitFor();
    assert.equal(await winner.getAttribute("data-artwork-id"), record.id);
    await winner.locator("summary").click();
    const text = await winner.innerText();
    for (const key of ["title", "credit", "record", "revision"])
      assert(text.includes(record[key]));
  }
};
