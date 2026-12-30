const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict"),
  { DatabaseSync } = require("node:sqlite"),
  path = require("node:path");
const [bundle, output] = process.argv.slice(2).map((v) => path.resolve(v));
const db = new DatabaseSync(":memory:");
const sql = {
  exec(q, ...args) {
    const rows = db.prepare(q).all(...args);
    return { toArray: () => rows };
  },
};
const modules = path.resolve(__dirname, "../../legacy/node_modules");
const src = require(path.join(modules, "esbuild")).buildSync({
  entryPoints: [path.resolve(__dirname, "../backend/methods.ts")],
  bundle: true,
  platform: "node",
  format: "cjs",
  write: false,
  nodePaths: [modules],
}).outputFiles[0].text;
const target = {};
Function("module", "exports", "require", src)(target, {}, require);
const methods = target.exports.appBackend.methods;
const call = (memberId) => (method, input) =>
  methods[method].call(
    input,
    { ctx: { storage: { sql } } },
    {
      computerId: "local",
      role: "member",
      scope: { kind: "team", teamId: "local-team" },
      actor: { kind: "member", memberId },
    },
  );
const errors = [],
  browsers = [];
async function open(engine, id, width) {
  const browser = await engine.launch();
  browsers.push(browser);
  const p = await browser.newPage({
    hasTouch: engine === webkit,
    viewport: { width, height: 870 },
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(4000);
  p.on("pageerror", (e) => errors.push(e.message));
  let lost = false,
    offline = Boolean(process.env.DROP_RECEIPT);
  await p.exposeFunction("profileMethod", async (method, input) => {
    if (method === "postcardReceipt" && offline && lost) {
      offline = false;
      throw Error("Offline during receipt check");
    }
    const reply = await call(id)(method, input);
    if (
      id === "two" &&
      !lost &&
      (method === "submitPostcard" || method === "finishPostcard") &&
      reply.status === 200
    ) {
      lost = true;
      throw Error("Lost write reply");
    }
    return reply;
  });
  await p.route("**/*", (r) => {
    const url = new URL(r.request().url());
    if (url.host !== "oyster.example.test") return r.abort();
    const file = path.join(
      bundle,
      url.pathname === "/" ? "index.html" : url.pathname,
    );
    if (!file.startsWith(bundle + path.sep) || file.endsWith("/bridge.js"))
      return r.fulfill({ contentType: "text/javascript", body: "" });
    return r.fulfill({ path: file });
  });
  await p.goto("https://oyster.example.test/");
  await p.locator("#lk-find input").fill("tali");
  await press(p.locator("#lk-find button"));
  await press(p.locator("[data-book]"));
  return p;
}
const press = (loc) =>
  loc.page().context().browser().browserType().name() === "webkit"
    ? loc.tap()
    : loc.click();
const click = (p, name) =>
  press(p.locator(".lk-guest").getByRole("button", { name, exact: true }));
const see = (p, text) =>
  p.locator(".lk-guest").getByText(text, { exact: false }).first().waitFor();
(async () => {
  const { blank } = await import("../backend/validate.mjs");
  const profile = blank();
  profile.config.handle = "tali";
  const owner = call("one");
  assert.equal(
    (
      await owner("saveProfile", {
        version: 0,
        document: JSON.stringify(profile),
      })
    ).status,
    200,
  );
  assert.equal((await owner("showProfile", { version: 1 })).status, 200);
  const a = await open(chromium, "one", 1280);
  await click(a, "Accept postcards");
  await see(a, "Members can send");
  const b = await open(webkit, "two", 390);
  await b.getByText("Send a finished PNG or a plain message").tap();
  await b.getByLabel("Display name (optional)", { exact: true }).fill("Rae");
  await b
    .getByLabel("Message or photo description")
    .fill("First light on the bay");
  await b.locator(".lk-guest details form input[type=file]").setInputFiles({
    name: "bay.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      await b.evaluate(() => {
        const c = document.createElement("canvas");
        c.width = 320;
        c.height = 144;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#ffab65";
        ctx.fillRect(0, 0, 320, 144);
        ctx.fillStyle = "#fff4c7";
        ctx.beginPath();
        ctx.arc(205, 76, 53, 0, 2 * Math.PI);
        ctx.fill();
        ctx.fillStyle = "#234559";
        ctx.fillRect(0, 84, 320, 60);
        for (let i = 0; i < 14; i++) {
          ctx.fillStyle = i % 2 ? "#6c919e" : "#feb267";
          ctx.fillRect(203 - ((i * 13) % 51), 86 + i * 4, 72 - i * 4, 2);
        }
        return c.toDataURL().split(",")[1];
      }),
      "base64",
    ),
  });
  await b.locator(".lk-guest details form input[type=checkbox]").tap();
  await b.getByRole("button", { name: "Send for review" }).first().tap();
  if (process.env.DROP_RECEIPT) {
    await see(b, "Keep this reference");
    await b.getByRole("button", { name: "Send for review" }).first().tap();
  }
  await see(b, "Sent for review");
  await b.getByText("Check a postcard submission").tap();
  const reference = await b.getByLabel("Submission reference").inputValue();
  assert.match(reference, /^[a-f0-9-]{36}$/);
  await click(b, "Check receipt");
  await see(b, "Received for review");
  assert.equal(db.prepare("SELECT count(*) n FROM lk_postcards").get().n, 1);
  console.log("PASS lost write reply, receipt lookup, one saved card");
  await click(a, "Review postcards");
  await click(a, "Approve");
  await click(b, "Refresh");
  await see(b, "No featured");
  await click(a, "Show in guestbook");
  await see(a, "listed ·");
  await click(b, "Refresh");
  await see(b, "No featured");
  const listed = JSON.parse(
    (
      await call("two")("guestPage", {
        handle: "tali",
        before: 2147483647,
        review: false,
        guestbook: true,
      })
    ).data,
  );
  assert.equal(listed.item.caption, "First light on the bay");
  assert.equal(listed.item.history, undefined);
  await click(a, "Feature");
  await see(a, "featured ·");
  await click(b, "Refresh");
  await see(b, "First light on the bay");
  await b.locator(".lk-guest article img").evaluate((img) => img.decode());
  for (const [p, n] of [
    [a, "review"],
    [b, "visitor"],
  ]) {
    assert.ok(
      await p
        .locator(".lk-guest")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
    await p.screenshot({ path: path.join(output, n + ".jpg") });
  }
  console.log(
    "PASS Chromium owner, WebKit visitor, PNG decoded, approved then featured",
  );
  assert.equal(
    await b.getByRole("button", { name: "Delete postcard" }).count(),
    0,
  );
  await click(a, "Delete postcard");
  await see(a, "You can’t undo");
  assert.equal(
    await a
      .getByRole("button", { name: "Cancel", exact: true })
      .evaluate((el) => el === document.activeElement),
    true,
  );
  await click(a, "Cancel");
  assert.equal(
    await a.getByRole("button", { name: "Delete permanently" }).count(),
    0,
  );
  await click(b, "Refresh");
  await see(b, "First light on the bay");
  await click(a, "Withdraw");
  await see(a, "withdrawn ·");
  await click(b, "Refresh");
  await see(b, "No featured");
  assert.equal(await b.locator(".lk-guest article img").count(), 0);
  await click(a, "Delete postcard");
  await click(a, "Delete permanently");
  await see(a, "Postcard deleted.");
  await see(a, "No postcards to review.");
  await click(a, "Refresh");
  await see(a, "No postcards to review.");
  await click(b, "Refresh");
  await see(b, "No featured");
  assert.equal(await a.locator(".lk-guest article").count(), 0);
  console.log(
    "PASS owner confirmation, cancel, permanent deletion and refreshed readers",
  );
  assert.deepEqual(errors, []);
  console.log("PASS withdrawn postcard gone after refresh, no browser errors");
})()
  .catch((e) => {
    console.error(e, errors);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all(browsers.map((b) => b.close()));
    db.close();
  });
