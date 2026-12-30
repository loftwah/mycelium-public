// Exercise a local digest-checked build, or reuse the journey from an installed frame.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { reviewPackage, validatePackage } from '../../launch-kit/modules/package.js';

export async function exercise(page, app, out, touch, confirmSave = async () => {}) {
  const locate = (key) => app.locator(key);
  const ready = () => locate('#export:enabled').waitFor({ timeout: 25000 });
  const mode = (name) => locate('[data-mode="' + name + '"]');
  const choose = (name) => touch ? mode(name).tap() : mode(name).press('Enter');
  const save = async (label) => {
    await ready();
    const pending = page.waitForEvent('download', { timeout: 18000 });
    await locate('#export').click();
    await confirmSave();
    const file = await pending;
    assert.equal(file.suggestedFilename(), 'launch-kit.zip');
    const path = join(out, label + '.zip');
    await file.saveAs(path);
    const bytes = new Uint8Array(await readFile(path));
    const kit = await reviewPackage(bytes);
    console.log(label, kit.imageHashes.size, kit.digest);
    return { kit, bytes, path };
  };
  await ready();
  const start = app.url();
  const windows = page.context().pages().length;
  const title = locate('[name=title]');
  await title.fill('Relay Social Club');
  await locate('[name=x]').press('Home');
  await locate('[name=zoom]').press('ArrowRight');
  await ready();
  await page.context().setOffline(true);
  try {
    const full = await save('before');
    await validatePackage(full.bytes);
    assert.equal(full.kit.imageHashes.size, 9);
    assert.equal(full.kit.settings.title, 'Relay Social Club');
    assert.equal(full.kit.settings.x, 0);
    assert.equal(full.kit.settings.zoom, 101);
    await choose('icons');
    await ready();
    assert.equal(await mode('icons').getAttribute('aria-pressed'), 'true');
    assert.equal(await locate('#continue').isVisible(), false);
    assert.equal(await locate('.social-preview').isVisible(), false);
    assert.equal(await title.isVisible(), true);
    assert(await app.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await app.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: join(out, 'icons.png') });
    const icons = await save('icons');
    assert.equal(icons.kit.imageHashes.size, 8);
    assert.equal(icons.kit.sourceSha256, full.kit.sourceSha256);
    assert.deepEqual(icons.kit.settings, full.kit.settings);
    for (const [name, digest] of icons.kit.imageHashes)
      assert.equal(full.kit.imageHashes.get(name), digest, name);
    const text = (file) => new TextDecoder().decode(icons.kit.files.get(file));
    assert.doesNotMatch(text('head.html'), /og:image|social-1200/);
    assert.match(text('readme.txt'), /eight PNGs/);
    await assert.rejects(validatePackage(icons.bytes));
    await locate('#config').setInputFiles(icons.path);
    await locate('#saved-kit[open]').waitFor();
    assert.equal(await locate('#saved-output option').count(), 8);
    await locate('#saved-close').click();
    await app.evaluate(() => {
      for (const key of ['package', 'icons', 'package']) {
        document.querySelector('[data-mode="' + key + '"]').click();
        if (!document.querySelector('#export').disabled) throw Error('Stale ZIP offered');
      }
    });
    await ready();
    assert.equal(await mode('package').getAttribute('aria-pressed'), 'true');
    assert.equal(await locate('#continue').isVisible(), true);
    const back = await save('after');
    assert.equal(back.kit.digest, full.kit.digest);
    assert.equal(app.url(), start);
    assert.equal(page.context().pages().length, windows);
    console.log('Offline switch, eight matching PNGs, reopen and exact full ZIP passed');
  } finally {
    await page.context().setOffline(false);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const playwright = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const base = 'http://127.0.0.1:' + (Number(process.env.PREVIEW_PORT) || 19476);
  for (const [engine, width] of [['chromium', 1200], ['webkit', 320]]) {
    const browser = await playwright[engine].launch();
    try {
      const out = await mkdtemp(join(process.env.EVIDENCE_DIR || tmpdir(), engine + '-'));
      console.log(out);
      const page = await browser.newPage({ viewport: { width, height: 840 }, hasTouch: width < 600 });
      await page.context().route('**/*', r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(base + '/launch-kit/');
      await exercise(page, page, out, width < 600);
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  }
}
