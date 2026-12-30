const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const rid = JSON.parse(
  fs.readFileSync(process.argv[2] + "/share/local.log"),
).active;
const browsers = [];
async function open(engine, phone = false) {
  const b = await engine.launch();
  browsers.push(b);
  const { page, f, call } = await require(process.env.SHARE_HOST).open(
    {
      newPage: () =>
        b.newPage({
          viewport: phone
            ? { width: 390, height: 844 }
            : { width: 1300, height: 950 },
          hasTouch: phone,
          reducedMotion: "reduce",
        }),
    },
    rid,
  );
  assert.equal(new URL(page.url()).hostname, "127.0.0.1");
  await f.waitForSelector("#liked-artwork:enabled");
  await f.waitForSelector("#keep-view:enabled", { state: "attached" });
  const tap = async (sel) => f.locator(sel).first()[phone ? "tap" : "click"]();
  await tap("#see-archive");
  const row = "[data-artwork-grid] [data-artwork-id]";
  const ids = () =>
    f.locator(row).evaluateAll((els) => els.map((x) => x.dataset.artworkId));
  const read = () => call("readReactions", {});
  const like = row + " [data-share-quick-like]",
    less = row + " [data-share-less]";
  const wait = () =>
    f.waitForSelector("[data-reaction][aria-disabled=true]", {
      state: "detached",
    });
  return { read, f, ids, like, less, tap, wait };
}
async function emptyChecks(a, phone) {
  const f = a.f;
  assert.deepEqual((await a.read()).items, []);
  const q = f.locator(".gallery-controls [name=art]");
  const heading = async (text) => {
    assert.deepEqual(await a.ids(), []);

    assert.equal(
      await f.locator(".gallery-empty h2").textContent({ timeout: 1800 }),
      text,
    );
  };
  const follow = async (text) => {
    const b = f
      .locator(".gallery-empty")
      .getByRole("button", { name: text, exact: true });
    if (phone) await b.tap();
    else await b.press("Enter");
    assert(await q.evaluate((el) => el === document.activeElement));
  };
  await a.tap("#liked-artwork");
  await heading("No liked artwork yet");
  assert.equal(
    await f.locator(".gallery-empty p").textContent(),
    "Give a piece a thumbs-up using Feedback, then find it here.",
  );
  await q.fill("zqxxnomatches");
  await q.press("Enter");
  await heading("No artwork matches these filters");
  await follow("Clear filters");
  await heading("No liked artwork yet");
  await follow("Browse all artwork");
  assert((await a.ids()).length > 0);
  await q.fill("zqxxnomatches");
  await q.press("Enter");
  await heading("No artwork matches these filters");
  await follow("Browse all artwork");
  assert((await a.ids()).length > 0);

  const orientation = f.locator(".gallery-controls [name=orientation]");
  await a.tap(".gallery-filter-menu summary");
  await orientation.selectOption("portrait");
  await a.tap(".gallery-filter-menu summary");
  await q.fill("filtertest000");
  await q.press("Enter");
  const results = f.locator(".gallery-results");
  assert.equal(await results.locator(".gallery-active-filter").count(), 2);
  await results
    .getByRole("button", { name: "Remove filter: filtertest000" })
    .press("Enter");
  assert.equal(await orientation.inputValue(), "portrait");
  assert.equal(await q.inputValue(), "");
  assert((await a.ids()).length);
  await q.fill("filtertest000");
  await q.press("Enter");
  await results.getByRole("button", { name: "Clear filters" }).press("Enter");
  assert.equal(await orientation.inputValue(), "any");
  assert.equal(await results.locator(".gallery-active-filter").count(), 0);
  assert(await q.evaluate((el) => el === document.activeElement));
  await a.tap("#see-archive");
  console.log(
    "PASS empty gallery, likes, filters and focus",
    phone ? "phone" : "desktop",
  );
}
(async () => {
  const a = await open(chromium);
  assert.deepEqual(
    (await a.read()).items,
    [],
    "Use an empty isolated test account",
  );
  const b = await open(webkit, true);
  await emptyChecks(a, false);
  await emptyChecks(b, true);
  const first = (await a.ids())[0];
  const size = await a.f.locator(a.like).first().boundingBox();
  console.log("button", size);
  assert(size.height >= 44);
  assert.equal(
    await a.f
      .locator(a.like + " svg")
      .first()
      .count(),
    1,
  );
  await a.tap(a.like);
  await a.wait();
  assert.equal((await a.read()).items[0].liked, true);
  await b.tap(b.less);
  await b.wait();
  assert.equal((await b.read()).items[0].less, false);
  await b.f.getByText(/Review the latest reactions/).waitFor();
  await b.tap(b.less);
  await b.wait();
  assert.equal((await b.read()).items[0].less, true);
  const c = await open(chromium);
  await c.tap("#liked-artwork");
  assert.deepEqual(await c.ids(), [first]);
  assert.equal(await c.f.locator("#archive-view").isVisible(), false);
  assert.equal(
    await c.f.locator(c.like).first().getAttribute("aria-pressed"),
    "true",
  );
  const reference = require("../legacy/node_modules/esbuild").buildSync({
    stdin: {
      contents:
        'export {galleryPage,artworkFilters,galleryHref} from "./share-gallery.ts"',
      resolveDir: process.env.APP_COMPOSER + "/src/lib",
    },
    bundle: true,
    platform: "node",
    format: "iife",
    globalName: "original",
    write: false,
  });
  const { galleryPage, artworkFilters, galleryHref } = Function(
    reference.outputFiles[0].text + ";return original",
  )();
  const data = JSON.parse(fs.readFileSync(process.env.CATALOGUE));
  const expected = galleryPage(
    data,
    [],
    artworkFilters(new URLSearchParams({ related: first })),
  ).items.map((x) => x.assetId);
  await c.tap("[data-artwork-grid] [data-like-similar]");
  assert.deepEqual(await c.ids(), expected);
  console.log("Matching original related results", first, expected.length);
  await c.tap("#liked-artwork");
  await c.tap(c.less);
  await c.wait();
  await c.tap(c.like);
  await c.wait();
  assert.deepEqual(await c.ids(), []);
  assert.deepEqual((await c.read()).items, []);
  await c.tap("#liked-artwork");
  const note = "Private test α · ".padEnd(1000, "z");
  const show = async (ctx) => {
    await ctx.tap("[data-artwork-grid] [data-artwork-feedback]");
    const editor = ctx.f.locator("dialog[open] [data-review-form]");
    await editor.locator("textarea:enabled").waitFor();
    return editor;
  };
  const editor = await show(c);
  await editor.locator("[value=up]").check();
  await editor.locator('[value="4"]').check();
  await editor.locator("textarea").fill(note);
  await editor.locator("[type=submit]").click();
  await editor.getByText("Private feedback saved.").waitFor();
  // Maestro preserves a deliberate quick unlike when a note changes.
  assert.deepEqual((await c.read()).items, []);
  await editor.locator("[data-review-remove]").click();
  await editor.getByText("Feedback removed.").waitFor();
  await editor.locator("[value=up]").check();
  await editor.locator('[value="4"]').check();
  await editor.locator("textarea").fill(note);
  await editor.locator("[type=submit]").click();
  await editor.getByText("Private feedback saved.").waitFor();
  assert.equal((await c.read()).items[0].liked, true);
  const d = await open(chromium);
  const other = await show(d);
  assert.equal(await other.locator("textarea").inputValue(), note);
  assert(await other.locator('[value="4"]').isChecked());
  await other.locator("[value=down]").check();
  await other.locator('[name=quality][value=""]').check();
  await other.locator("[type=submit]").click();
  await other.getByText("Private feedback saved.").waitFor();
  assert.deepEqual((await d.read()).items, []);
  await editor.locator("textarea").fill("stale draft");
  await editor.locator("[type=submit]").click();
  await editor.getByText(/Copy your note/).waitFor();
  assert.equal(await editor.locator("textarea").inputValue(), "stale draft");
  await other.locator("[data-review-remove]").click();
  await other.getByText("Feedback removed.").waitFor();
  assert.equal(await other.locator("textarea").inputValue(), "");
  console.log(
    "PASS full-length note, rating, reopen, vote change, stale draft and removal",
  );
  {
    const a = await open(chromium);
    const candidates = await a.ids();
    const related = (id, more = {}) =>
      galleryPage(
        data,
        [],
        artworkFilters(new URLSearchParams({ related: id, ...more })),
      );

    const similarIds = (p) => p.items.map((x) => x.assetId);
    for (const pred of [(n) => n > 24, (n) => n === 0]) {
      const index = candidates.findIndex((id) => pred(related(id).total));
      assert(index >= 0);
      const id = candidates[index];
      const expected = related(id);
      const row = a.f
        .locator("[data-artwork-grid] [data-artwork-id]")
        .nth(index);
      await row.locator("[data-share-quick-like]").click();
      await a.wait();
      await row.locator("[data-like-similar]").click();
      assert.deepEqual(await a.ids(), similarIds(expected));
      if (expected.nextAfter) {
        const pages = [similarIds(expected)];
        let current = expected;
        const seen = new Set(pages[0]);
        while (current.nextAfter) {
          const href = galleryHref(
            artworkFilters(new URLSearchParams({ related: id })),
            { after: current.nextAfter },
          );
          current = galleryPage(
            data,
            [],
            artworkFilters(
              new URL(href, "https://reference.invalid").searchParams,
            ),
          );
          const ids = similarIds(current);
          assert(ids.length > 0);
          for (const entry of ids) {
            assert(!seen.has(entry));
            seen.add(entry);
          }
          await a.tap("#next");
          assert.deepEqual(await a.ids(), ids);
          pages.push(ids);
        }
        assert.equal(seen.size, expected.total);
        assert(await a.f.locator("#next").isDisabled());
        for (const ids of pages.slice(0, -1).reverse()) {
          await a.tap("#back");
          assert.deepEqual(await a.ids(), ids);
        }
        const query = expected.items[0].title.split(" ")[0];
        await a.f.locator(".gallery-controls [name=art]").fill(query);
        await a.f.locator(".gallery-controls [name=art]").press("Enter");
        assert.deepEqual(
          await a.ids(),
          similarIds(related(id, { art: query })),
        );
      }
      if (!expected.total) {
        const empty = a.f.locator(".gallery-empty");
        assert.equal(
          await empty.locator("h2").innerText(),
          "No artwork shares these tags yet",
        );
        await a.f
          .getByRole("button", { name: "Back to original artwork" })
          .press("Enter");
        await a.f.locator("dialog.proof[open]").waitFor();
        assert.equal(
          await a.f.locator("dialog.proof #review h2").first().textContent(),
          expected.relatedTitle,
        );
        assert(
          (await a.f.locator("dialog.proof #review").textContent()).includes(
            id,
          ),
        );
        await a.f.locator("dialog.proof header button").press("Enter");
        await empty
          .getByRole("button", { name: /^Browse .+ artwork$/ })
          .first()
          .press("Enter");
        assert.equal(
          await a.f.locator(".gallery-controls [name=project]").inputValue(),
          expected.relatedProject,
        );
        assert.deepEqual(
          await a.ids(),
          similarIds(
            galleryPage(
              data,
              [],
              artworkFilters(
                new URLSearchParams({
                  project: expected.relatedProject,
                  sort: "featured",
                }),
              ),
            ),
          ),
        );
      }
      console.log("PASS", id, expected.total);
      await a.tap("#liked-artwork");
      await a.tap(a.like);
      await a.wait();
      await a.tap("#see-archive");
    }
    assert.deepEqual((await a.read()).items, []);
  }
  console.log("PASS persisted, conflict, reload, liked artwork and undo");
})().finally(() => Promise.all(browsers.map((b) => b.close())));
