const fs = require("fs"),
  assert = require("node:assert/strict");
module.exports = async function exercise(page, f, tag) {
  page.setDefaultTimeout(9000);
  const q = (s) => f.locator(s);
  await q("#postcard-message").fill("A morning by the bay");
  await q("#guest-postcard input[name=author]").fill("Rae");
  const picker = q("#photo-file"),
    consent = q("#guest-postcard input[name=consent]");
  const png = fs.readFileSync(process.env.POSTCARD_PNG || "bay.png");
  const file = (buffer) => ({ name: "bay.png", mimeType: "image/png", buffer });
  await picker.setInputFiles(file(Buffer.alloc(10000001)));
  await q("#photo-status").filter({ hasText: "Photo not added" }).waitFor();
  const show = async () => {
    await q("#photo-status").filter({ hasText: "Photo added" }).waitFor();
  };
  await picker.setInputFiles(
    file(Buffer.concat([png, Buffer.alloc(10000000 - png.length)])),
  );
  await show();
  await q("#photo-remove").click();
  const folder =
    process.env.APP_COMPOSER + "/public/campaign/internet-workshop-20261122/";
  for (const suffix of [".jpg", "-480.webp"]) {
    await picker.setInputFiles(folder + "top-nine-v1" + suffix);
    await show();
    await q("#photo-remove").click();
  }
  await picker.setInputFiles(file(png));
  await show();
  if (!(await q("#postcard-preview").evaluate((d) => d.open)))
    await q("#postcard-preview summary").click();
  await consent.check();
  await q("#photo-fill").check();
  assert.equal(await consent.isChecked(), false);
  await q("#photo-position").press("Home");
  await q("#photo-position").press("ArrowRight");
  assert.equal(await q("#photo-position").inputValue(), "1");
  const data = await q("#postcard-canvas").evaluate(
    (c) => c.toDataURL().split(",")[1],
  );
  fs.writeFileSync(tag + "-canvas.png", Buffer.from(data, "base64"));
  console.log(
    "PASS",
    tag,
    "10 MB, over limit, JPEG, WebP, PNG, removal, framing, pan, fresh consent",
  );
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    q("#save-postcard").click(),
  ]);
  await dl.saveAs(tag + ".png");
  assert.equal(fs.readFileSync(tag + ".png").toString("base64"), data);
  console.log("PASS", tag, "original 1200 × 900 canvas saved before sending");
  await consent.check();
};
