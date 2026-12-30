// Use a fresh disposable browser context with an empty Paperwork frame.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
module.exports = async function testPaperwork({
  page,
  frame: f,
  fixtureDirectory,
  output,
  releaseId,
}) {
  const fixture = path.resolve(fixtureDirectory) + path.sep;
  const json = (file) => JSON.parse(fs.readFileSync(file));
  const inputs = {
    "fixture-manifest.json":
      "7cbbd03aa675c1aac9e8ff5b2c1b123e6c97a31d86f9aeca30f64d14f4477242",
    "expected-fields-example.json":
      "12cd1a883d895f49010f7c2a7241e2bfcc34d3d13437cbd9068f19e5c33d5db4",
    "demo-signature-transparent.png":
      "9557f82954c8bbcf99b20cae3180ab4f9d010a4f1c5025c29e0cc4fdcc9462bb",
    "negative-truncated.pdf":
      "bbc48a9ec267d826853baee6ae3301b98df228c23403ed10e35a8f7733c4fe97",
    "paperwork-lab-interactive-mixed.pdf":
      "f2fc329a1cbeb3d64302d77120da7d302c6b9e940ce6e9ac5893920ab9cf8142",
    "negative-password-protected.pdf":
      "076c2a0ff2fc9f08e0e3be884f1c1e55e7cc17ee8bb93f696324566852cfa32a",
  };
  for (const [file, digest] of Object.entries(inputs)) {
    assert.equal(
      crypto
        .createHash("sha256")
        .update(fs.readFileSync(fixture + file))
        .digest("hex"),
      digest,
      file,
    );
  }
  const origin = new URL(page.url()).origin,
    r = { releaseId };
  assert.equal(new URL(f.url()).origin, origin);
  assert(
    new URL(f.url()).pathname.startsWith(
      "/ui/maestro-paperwork/" + releaseId + "/",
    ),
  );
  assert.equal(await f.locator("[data-field]").count(), 0);
  fs.mkdirSync(output, { recursive: false });
  const el = (s) => f.locator(s);
  const download = async (button, name) => {
    const [d] = await Promise.all([
      page.waitForEvent("download"),
      button.click(),
    ]);
    const file = path.join(output, name);
    await d.saveAs(file);
    return file;
  };
  const shot = (suffix = "") =>
    page.screenshot({ path: path.join(output, "paperwork" + suffix + ".png") });
  const expected = json(fixture + "expected-fields-example.json");
  const traffic = [],
    failed = [];
  const failure = (req) => failed.push(req.method());
  page.on("requestfailed", failure);
  const restrict = (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.protocol === "blob:") return route.continue();
    const allow =
      req.method() === "GET" &&
      url.origin === origin &&
      url.pathname.startsWith("/ui/maestro-paperwork/" + r.releaseId + "/") &&
      !url.search;
    traffic.push([req.method(), allow]);
    return allow ? route.continue() : route.abort();
  };
  await page.route("**/*", restrict);
  try {
    const pick = el("#pdf-file"),
      field = (k) => el('[data-field="' + k + '"]');
    await pick.setInputFiles(fixture + "paperwork-lab-interactive-mixed.pdf");
    await field("full_name").waitFor({ timeout: 15000 });
    await page.context().setOffline(true);
    console.log("Network offline after opening form");
    assert(await field("immutable_id").isDisabled());
    assert.equal(await field("reference_code").getAttribute("maxlength"), "12");
    for (const key of [
      "full_name",
      "reference_code",
      "contact_email",
      "comments",
    ])
      await field(key).fill(expected[key]);
    await field("subscribe").check();
    await field("terms_seen").uncheck();
    const post = f.getByRole("radio", {
      name: "contact method, Post",
      exact: true,
    });
    await post.press("Space");
    await post.press("ArrowRight");
    assert(
      await f
        .getByRole("radio", { name: "contact method, In Person", exact: true })
        .isChecked(),
    );
    await field("delivery_window").selectOption("Evening");
    await field("document_type").selectOption("Follow-up");
    console.log("PASS first page fields");
    await shot("-first");
    const ready = async (n) =>
      f.waitForFunction(
        (n) =>
          document.querySelector("#page").dataset.rendered === String(n) &&
          document.querySelector("#page").getAttribute("aria-busy") === "false",
        n,
        { timeout: 6000 },
      );
    const go = async (n) => {
      await ready(n - 1);
      await el("#page-number").selectOption({ value: String(n) });
      await ready(n);
      assert.equal(await el("#page-number").inputValue(), String(n));
      console.log("Page", n + 1, "ready");
    };
    assert.equal(await el("#page-number option").count(), 4);
    await go(1);
    await field("case_note").fill(expected.case_note, { timeout: 3500 });
    await field("case_note").press("Tab");
    await require("./actions.cjs")({ page, f, fixture, shot, go });
    const pdf = await download(el("#save"), "mixed.pdf");
    await pick.setInputFiles(pdf);
    await f.waitForFunction(
      (value) =>
        document.querySelector('[data-field="full_name"]')?.value === value,
      expected.full_name,
      { timeout: 10000 },
    );
    assert.equal(await field("full_name").inputValue(), expected.full_name);
    console.log("PASS reopened");
    await ready(0);
    await field("full_name").fill("Unsaved Example");
    await pick.setInputFiles(fixture + "negative-password-protected.pdf");
    await el("#pdf-password").waitFor({ timeout: 8500 });
    await el("#prepare-cancel").click();
    assert.equal(await field("full_name").inputValue(), "Unsaved Example");
    await pick.setInputFiles(fixture + "negative-truncated.pdf");
    await f.waitForFunction(
      () => document.querySelector("#status").textContent.includes("damaged"),
      null,
      { timeout: 8500 },
    );
    assert.equal(await field("full_name").inputValue(), "Unsaved Example");
    console.log(
      "PASS negative cases",
      traffic.length,
      "requests after load",
      traffic.filter((t) => !t[1]),
    );
    await shot();
    assert.equal(traffic.filter((t) => !t[1]).length, 0);
    assert.deepEqual(failed, []);
    return pdf;
  } finally {
    page.off("requestfailed", failure);
    await page.context().setOffline(false);
    await page.unroute("**/*", restrict);
  }
};
