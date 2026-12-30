const fs = require("node:fs"),
  assert = require("node:assert/strict");
async function open(browser, rid) {
  const origin = process.env.OYSTER_URL;
  assert(
    [
      "http://127.0.0.1:19625",
      "https://oyster.example.invalid",
    ].includes(origin),
  );
  assert.match(rid, /^rel_[a-f0-9]{12}$/);
  const page = await browser.newPage({
    viewport: { width: 1300, height: 950 },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(45000);
  await page.route("**/*", (r) =>
    r.request().url().startsWith("blob:null/") ||
    new URL(r.request().url()).origin === origin
      ? r.continue()
      : r.abort(),
  );
  await page.goto(origin);
  assert.equal(new URL(page.url()).origin, origin);
  const field = page.locator("input");
  await field.waitFor();
  try {
    await field.fill(
      fs.readFileSync(process.env.OYSTER_OWNER_FILE, "utf8").trim(),
    );
    await field.press("Enter");
  } catch {
    throw Error("Owner sign-in failed");
  }
  await page.getByRole("button", { name: "Open Apps", exact: true }).waitFor();
  await page.goto(origin + "/apps/maestro-share/");
  const match = (f) =>
    f.url().startsWith(origin + "/ui/maestro-share/" + rid + "/");
  const f =
    page.frames().find(match) ||
    (await page.waitForEvent("framenavigated", { predicate: match }));
  await f.waitForFunction(() => typeof window.callShare === "function");
  return {
    page,
    f,
    call: (m, input) =>
      f.evaluate(([m, input]) => window.callShare(m, input), [m, input]),
  };
}
module.exports = { open };
