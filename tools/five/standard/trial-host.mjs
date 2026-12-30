import fs from "node:fs";
import assert from "node:assert/strict";
export const url = "http://127.0.0.1:19633";
export const { key } = JSON.parse(fs.readFileSync("host/local.json"));
export const installations = async () => {
  const res = await fetch(url + "/api/installations", {
    headers: { authorization: "Bearer " + key },
    redirect: "error",
  });
  assert.equal(res.status, 200);
  return res.json();
};

import { createRequire } from "node:module";
export const { chromium, webkit } = createRequire(import.meta.url)(
  "playwright",
);
export async function open(browser, slug, releaseId, hasTouch = false) {
  const page = await browser.newPage({ hasTouch, reducedMotion: "reduce" });
  page.setDefaultTimeout(9000);
  await page.route("**/*", (r) =>
    r.request().url().startsWith("blob:null/") ||
    new URL(r.request().url()).origin === url
      ? r.continue()
      : r.abort(),
  );
  const address = url + "/apps/" + slug + "/";
  await page.goto(address);
  assert.equal(new URL(page.url()).origin, url);
  try {
    await page.locator("input:visible").fill(key);
    await page.locator("input:visible").press("Enter");
  } catch {
    throw Error("Trial login failed");
  }
  await page.locator("input:visible").waitFor({ state: "hidden" });
  await page.goto(address);
  await page.locator("iframe#oyster-app").waitFor();
  const f = await (
    await page.locator("iframe#oyster-app").elementHandle()
  ).contentFrame();
  await f.waitForURL(
    (u) =>
      u.origin === url && u.pathname === "/ui/" + slug + "/" + releaseId + "/",
  );
  assert(f, "Check active app frame");

  return { page, f };
}
