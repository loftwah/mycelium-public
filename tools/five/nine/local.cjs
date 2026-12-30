const assert = require("assert/strict"),
  fs = require("fs");
const origin = "http://127.0.0.1:19629";

async function open(b, rid, { touch = false } = {}) {
  if (process.env.NINE_STANDARD === "1") {
    const trial = await import("../standard/trial-host.mjs");
    const { page, f } = await trial.open(b, "top-nine", rid, touch);
    await page.setViewportSize(
      touch ? { width: 390, height: 844 } : { width: 1300, height: 950 },
    );
    await f.locator("[data-experience]").waitFor();
    return { page, f };
  }
  const key = fs.readFileSync("./private/host/.oyster-owner", "utf8").trim();
  const page = await b.newPage({
    viewport: touch
      ? { width: 390, height: 844 }
      : { width: 1300, height: 950 },
    hasTouch: touch,
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(16000);
  page.on("pageerror", (e) => console.log("Page error", e.name));
  page.on("response", (r) => {
    const u = new URL(r.url());
    if (u.pathname.includes("/methods/"))
      console.log(u.pathname.split("/").pop(), r.status());
  });
  await page.route("**/*", (r) =>
    r.request().url().startsWith("blob:null/") ||
    new URL(r.request().url()).origin === origin
      ? r.continue()
      : r.abort(),
  );
  await page.goto(origin);
  assert.equal(new URL(page.url()).origin, origin);
  try {
    await page.locator("input").fill(key);
    await page.locator("input").press("Enter");
  } catch {
    throw Error("Sign in failed");
  }
  await page.waitForTimeout(1400);
  await page.goto(origin + "/apps/top-nine/");
  let f;
  for (let i = 0; i < 160 && !f; i++) {
    f = page
      .frames()
      .find((f) => f.url().includes("/ui/top-nine/" + rid + "/"));
    await page.waitForTimeout(150);
  }
  assert(f, "App missing");
  await f.locator("[data-experience]").waitFor();
  return { page, f };
}
module.exports = { open };
