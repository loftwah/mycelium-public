import { chromium, installations, url } from "./trial-host.mjs";
import desktop from "./desktop.cjs";
import assert from "node:assert/strict";
const b = await chromium.launch();
try {
  const { page } = await desktop.open(b);
  const target = (await installations()).find(
    (x) => x.installationId === "maestro-share",
  );
  const item = "it-kept-working";
  const address = new URL("/apps/tourtois/", url);
  address.search = new URLSearchParams({
    app: target.appId,
    intent: "navigate",
    artwork: item,
  });
  await page.goto(address.href);
  const detail = page
    .frameLocator('iframe[src*="/ui/maestro-share/"]')
    .first()
    .locator("dialog[open][aria-label='Artwork review'] [data-gallery-copy]")
    .first();
  try {
    await detail.waitFor({ timeout: 8000 });
  } finally {
    console.log(
      "Artwork parameter consumed",
      !new URL(page.url()).searchParams.has("artwork"),
      "visible reviews",
      await detail.count(),
    );
  }
  assert.equal(
    await detail.getAttribute("data-gallery-copy"),
    "https://composer.loftwah.com/share/artwork/" + item,
  );
  assert(!new URL(page.url()).searchParams.has("artwork"));
} finally {
  await b.close();
}
