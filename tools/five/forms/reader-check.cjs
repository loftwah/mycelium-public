const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  { open } = require(process.env.PAPERWORK_HOST);
const [base, where, name] = process.argv.slice(2);
const engine = require("playwright")[name];
const out = base + "/" + where + "/" + name;
fs.mkdirSync(out, { recursive: true });
const fixture = process.env.PAPERWORK_FIXTURES + "/";
const source = fixture + "paperwork-lab-interactive-mixed.pdf";
(async () => {
  const b = await engine.launch();
  let step = "open",
    active;
  try {
    const x = await open(b, base, where, name === "webkit" ? 390 : 1280);
    active = x.page;
    const { page, f, traffic, errors, dialogs } = x;
    const l = (s) => f.locator(s).first(),
      click = (s) => l(s).click(),
      shot = (n) => page.screenshot({ path: out + "/" + n + ".jpg" });
    const dl = async (selector, file) => {
      const [d] = await Promise.all([
        page.waitForEvent("download", { timeout: 15000 }),
        click(selector),
      ]);
      await d.saveAs(out + "/" + file);
      console.log("download", file, fs.statSync(out + "/" + file).size);
    };
    await f.setInputFiles("#pdf-file", source);
    const field = l("[data-field=full_name]");
    await field.waitFor();
    await page.context().setOffline(true);
    page.setDefaultTimeout(10000);
    await field.fill("Casey Example");
    await field.press("Tab");
    const { PDFDocument, PDFName, PDFString } = require("pdf-lib");
    const long = await PDFDocument.create();
    for (let i = 1; i <= 500; i++)
      long
        .addPage([600, i % 12 === 1 ? 225 : 850])
        .drawText("Example section " + i);
    const large = Buffer.from(await long.save());
    long.addPage();
    const over = Buffer.from(await long.save());
    // Structural guard only. This fixture has no genuine certificate.
    const signed = await PDFDocument.create();
    signed.addPage().drawText("Example signed form");
    const ctx = signed.context;
    const marker = ctx.register(
      ctx.obj({ FT: "Sig", T: PDFString.of("Example"), V: { Type: "Sig" } }),
    );
    signed.catalog.set(PDFName.of("AcroForm"), ctx.obj({ Fields: [marker] }));
    const signature = Buffer.from(await signed.save());

    const set = async (buffer) =>
      f.setInputFiles(
        "#pdf-file",
        buffer
          ? { name: "example.pdf", mimeType: "application/pdf", buffer }
          : fixture + "negative-password-protected.pdf",
      );
    const focus = () =>
      f.evaluate(() => [
        document.activeElement.tagName,
        document.activeElement.id,
        document.activeElement.dataset.field,
      ]);
    const check = async () => {
      await f.waitForSelector("#reading-pages canvas");
      assert(!(await f.isVisible("#reading-edit")));
      assert(
        await f.evaluate(
          () => document.querySelector("#reader").scrollWidth <= innerWidth,
        ),
      );
    };
    const close = async () => {
      await click("#reading-close");
      await f.waitForSelector("#reader", { state: "hidden" });
      assert.equal(await field.inputValue(), "Casey Example");
      assert.equal((await focus())[2], "full_name");
      console.log("returned", step);
    };
    step = "cancel";
    await field.focus();
    console.log("before", await focus());
    await set();
    await f.waitForSelector("#pdf-password");
    await click("#prepare-cancel");
    await f.waitForSelector("#prepare-reader", { state: "hidden" });
    assert.equal(await field.inputValue(), "Casey Example");
    assert.equal((await focus())[2], "full_name");
    step = "XFA";
    await f.setInputFiles("#pdf-file", fixture + "../interop-264/xfa-form.pdf");
    await f.waitForFunction(() =>
      document.querySelector("#status").textContent.includes("XFA"),
    );
    assert.equal(await field.inputValue(), "Casey Example");
    console.log("XFA refused");
    await field.focus();
    step = "protected";
    await set();
    await f.fill("#pdf-password", "paperwork-demo-only");
    await click("#pdf-unlock button");
    await check();
    assert.equal(await f.inputValue("#pdf-password"), "");
    await shot("reader");
    await close();
    step = "signature marker";
    await set(signature);
    await check();
    assert.match(await f.innerText("#reading-notice"), /certificate/);
    await close();
    step = "500 pages";
    await set(large);
    await check();
    for (const target of [120, 500, 1]) {
      await f.evaluate((number) => {
        const root = document.querySelector("#reading-pages");
        root.scrollTop =
          root.querySelector('[data-page="' + number + '"]').offsetTop - 12;
      }, target);
      await f.waitForSelector(
        '#reading-pages [data-page="' + target + '"] canvas',
      );
      await f.waitForFunction(
        (n) =>
          document.querySelector("#reading-position").value === String(n - 1),
        target,
      );
      assert((await f.locator("#reading-pages canvas").count()) < 8);
      console.log("rendered", target);
    }
    await f.selectOption("#reading-position", "1");
    await f.waitForSelector('#reading-pages [data-page="2"] canvas');
    assert.equal(await f.inputValue("#reading-position"), "1");
    await close();
    step = "501 pages";
    await set(over);
    await checkStatus();
    async function checkStatus() {
      await f.waitForFunction(() =>
        document.querySelector("#status").textContent.includes("500 pages"),
      );
    }
    await click("#read");
    await f.waitForSelector("#reading-pages canvas");
    await click("#reading-edit");
    assert.equal(await field.inputValue(), "Casey Example");
    await dl("#save", "safe.pdf");
    const saved = await PDFDocument.load(fs.readFileSync(out + "/safe.pdf"));
    assert.equal(saved.getPageCount(), 4);
    assert.equal(
      saved.getForm().getTextField("full_name").getText(),
      "Casey Example",
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(dialogs, []);
    assert(!traffic.some((x) => !x[1]));
    console.log("PASS", name);
  } catch (e) {
    console.log("FAIL", step, e.message.slice(0, 240));
    if (active) await active.screenshot({ path: out + "/failure.jpg" });
    process.exitCode = 1;
  } finally {
    await b.close();
  }
})();
