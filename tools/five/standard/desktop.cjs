const assert = require("node:assert/strict");
const releases = require("./recovery.json");
exports.open = async (browser) => {
  const { url, key, installations } = await import("./trial-host.mjs");
  const installed = await installations();
  for (const [slug, name] of [
    ["spin", "Spin"],
    ["share", "Share"],
  ]) {
    const r = installed.find((x) => x.installationId === "maestro-" + slug);
    assert.equal(r.appId, releases[name].appId);
    assert.equal(r.release.artifact.artifactDigest, releases[name].digest);
  }
  assert.equal(
    installed.find((x) => x.installationId === "tourtois").release.releaseId,
    "rel_c5224b2a4304",
  );
  const page = await browser.newPage({
    viewport: { width: 1440, height: 950 },
    reducedMotion: "reduce",
    hasTouch: browser.browserType().name() === "webkit",
  });
  page.setDefaultTimeout(10000);
  await page.route("**/*", (r) =>
    r.request().url().startsWith("blob:null/") ||
    new URL(r.request().url()).origin === url
      ? r.continue()
      : r.abort(),
  );
  await page.goto(url + "/apps/tourtois/");
  assert.equal(new URL(page.url()).origin, url);
  try {
    await page.locator("input:visible").fill(key);
    await page.locator("input:visible").press("Enter");
  } catch {
    throw Error("Trial sign-in failed");
  }
  await page
    .getByRole("button", { name: "Maestro Share", exact: true })
    .first()
    .waitFor();
  return { page };
};
