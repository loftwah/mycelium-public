const { chromium, webkit } = require(
    process.env.PLAYWRIGHT_MODULE || "playwright",
  ),
  fs = require("fs"),
  assert = require("assert/strict"),
  path = require("path");
const engine = process.argv[2],
  base =
    "http://127.0.0.1:" +
    (Number(process.env.PREVIEW_PORT) || 19476) +
    "/launch-kit/",
  out = fs.mkdtempSync(
    path.join(
      process.env.EVIDENCE_DIR || require("node:os").tmpdir(),
      engine + "-",
    ),
  );
console.log(out);
async function save(page, btn, filename, confirm = async () => {}) {
  const ready = page.waitForEvent("download", { timeout: 15000 });
  await btn.click();
  await confirm();
  const file = await ready;
  const target = path.resolve(out, filename);
  await file.saveAs(target);
  console.log(filename, file.suggestedFilename(), fs.statSync(target).size);
  return target;
}
async function journey(page, p, confirm) {
  const el = (k) => p.locator(k),
    card = (k) => el("#card-panel " + k);
  const tab = (t) => el("[data-task=" + t + "]").click();
  const ready = () => card("#download:enabled").waitFor();
  const name = card("[name=name]");
  await el("#export:enabled").waitFor();
  await el("#sample-progress").getByText("Examples ready offline").waitFor();
  await el("#workspace [name=title]").fill("Glass House");
  await el("#export:enabled").waitFor();
  await page.context().setOffline(true);
  try {
    await tab("profile");
    await ready();
    await name.fill("Starting edit");
    await ready();
    const samples = card("[data-example]");
    assert.equal(await samples.count(), 6);
    for (let i = 0; i < 6; i++) {
      await samples.nth(i).click();
      await el("#replace-card [value=replace]").click();
      const key = await samples.nth(i).getAttribute("data-example");
      const recipe = JSON.parse(
        fs.readFileSync(
          path.join(__dirname, "../../launch-kit/examples", key + ".json"),
        ),
      );
      await card("#technical")
        .filter({ hasText: recipe.profile.id })
        .filter({ hasText: `"name": "${recipe.text.name}"` })
        .waitFor({ state: "attached" });
      await ready();
      assert.equal(await name.inputValue(), recipe.text.name);
    }
    console.log("Six bundled examples opened offline");
    await name.fill("Frankie Vale");
    await ready();
    await tab("help");
    await el("#resume-task").click();
    assert.equal(await name.inputValue(), "Frankie Vale");
    await el("[data-mode=icons]").click();
    assert.equal(
      await el("#workspace [name=title]").inputValue(),
      "Glass House",
    );
    await el("[data-card=night-signal-music]").click();
    await el("#replace-card [value=keep]").click();
    await tab("profile");
    assert.equal(await name.inputValue(), "Frankie Vale");
    await card("[data-example=night-signal-music]").click();
    await el("#replace-card [value=replace]").click();
    // A pending sample deliberately keeps the previous export usable.
    await card("#technical")
      .filter({ hasText: "fictional-night-signal" })
      .waitFor({ state: "attached" });
    await card("#private-project summary").waitFor();
    await ready();
    assert.equal(await name.inputValue(), "Night Signal");
    await name.fill("Moth Radio");
    await ready();
    await card("#private-project summary").click();
    await card("#include-originals").check();
    await tab("help");
    await el("#resume-task").click();
    assert.equal(await card("#include-originals").isChecked(), false);
    await card("#include-originals").check();
    const file = await save(
      page,
      card("#save-project"),
      "private.zip",
      confirm,
    );
    await save(page, card("#download"), "profile.png", confirm);
    await save(page, card("#export-recipe"), "recipe.json", confirm);
    await save(page, card("#export-profile"), "card.zip", confirm);
    await card("#compare").click();
    await card(".comparison").nth(4).waitFor();
    assert.equal(await card(".comparison").count(), 5);
    await save(page, card("#comparisons button").first(), "sheet.png", confirm);
    await p.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: out + "/card.png" });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    console.log(
      "offline projects, five treatments, both drafts and consent reset passed",
    );
    return file;
  } finally {
    await page.context().setOffline(false);
  }
}
async function exchange(b, page, p, file, confirm) {
  const orig = await b.newPage();
  orig.setDefaultTimeout(11000);
  await orig.route("**/*", (route) =>
    new URL(route.request().url()).origin ===
    "http://127.0.0.1:" + (Number(process.env.ORIGINAL_PORT) || 19649)
      ? route.continue()
      : route.abort(),
  );
  await orig.goto(
    "http://127.0.0.1:" +
      (Number(process.env.ORIGINAL_PORT) || 19649) +
      "/profile.html",
  );
  await orig.locator("#download:enabled").waitFor();
  await orig.context().setOffline(true);
  await orig.locator("#recipe").setInputFiles(file);
  await orig
    .locator("#recipe-status")
    .getByText(/Private project opened/)
    .waitFor();
  assert.equal(await orig.locator("[name=name]").inputValue(), "Moth Radio");
  const json = await save(
    orig,
    orig.locator("#export-recipe"),
    "original.json",
  );
  assert.deepEqual(
    JSON.parse(fs.readFileSync(json)),
    JSON.parse(fs.readFileSync(out + "/recipe.json")),
  );
  await save(orig, orig.locator("#download"), "original.png");
  await orig.locator("[name=name]").fill("Late Show");
  await orig.locator("#download:enabled").waitFor();
  await orig.locator("#private-project summary").click();
  await orig.locator("#include-originals").check();
  const sent = await save(orig, orig.locator("#save-project"), "return.zip");
  await page.context().setOffline(true);
  const card = (k) => p.locator("#card-panel " + k);
  await card("#recipe").setInputFiles(sent);
  await card("#recipe-status")
    .getByText(/Private project opened/)
    .waitFor();
  assert.equal(await card("[name=name]").inputValue(), "Late Show");
  await card("#recipe").setInputFiles({
    name: "damaged.zip",
    mimeType: "application/zip",
    buffer: Buffer.from("broken"),
  });
  await card("#recipe[aria-invalid=true]").waitFor({ state: "attached" });
  assert.equal(await card("[name=name]").inputValue(), "Late Show");
  assert(await card("#download").isEnabled());
  console.log(
    "same recipe in original, reverse project reopened, damaged ZIP retained card",
  );
}
module.exports = { journey, exchange, out };
if (require.main === module)
  (async () => {
    const b = await { chromium, webkit }[engine].launch();
    try {
      const page = await b.newPage({
        viewport: { width: engine === "webkit" ? 320 : 1180, height: 880 },
        hasTouch: true,
      });
      page.setDefaultTimeout(12000);
      const errors = [];
      page.on("pageerror", (e) => {
        console.log(e.message);
        errors.push(e.message);
      });
      let interrupted = false;
      await page.context().route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== new URL(base).origin) return route.abort();
        if (
          !interrupted &&
          url.pathname.includes("night-signal-optional-art")
        ) {
          interrupted = true;
          return route.abort();
        }
        return route.continue();
      });
      await page.goto(base);
      await page.locator("#retry-examples").waitFor();
      assert(interrupted);
      await page.locator("[data-task=profile]").click();
      const name = page.locator("#card-panel [name=name]");
      await name.fill("Harbour");
      await page.locator("#retry-examples").click();
      await page.getByText("Examples ready offline").waitFor();
      assert(await name.isVisible());
      assert.equal(await name.inputValue(), "Harbour");
      assert.equal(
        await page.locator("#task-bar [aria-pressed=true]").innerText(),
        "Profile card",
      );
      await page.locator("[data-mode=package]").click();
      console.log("Retry retained the active card and its edits");
      const file = await journey(page, page);
      await exchange(b, page, page, file);
      assert.deepEqual(errors, []);
    } finally {
      await b.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
