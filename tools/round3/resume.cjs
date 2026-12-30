// Run against the extracted private release served by tools/preview.py.
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const sample = name => fs.readFileSync(path.join(__dirname, 'managed', name), 'utf8')
const base = 'http://127.0.0.1:19476'

async function check(engine, width) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({
      viewport: { width, height: 810 }, hasTouch: true, reducedMotion: 'reduce'
    })
    page.setDefaultTimeout(7000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/*', route => new URL(route.request().url()).origin === base
      ? route.continue() : route.abort())
    const tap = name => page.getByRole('button', { name, exact: true }).tap()
    const expand = text => page.getByText(text, { exact: true }).tap()
    const field = name => page.getByRole('textbox', { name, exact: true })
    const fits = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    const resume = async text => {
      await expand('Paste a saved draw')
      await field('Ticket from a file or agent').fill(text)
      await tap('Resume draw')
    }
    await page.goto(base)
    const links = page.locator('nav a')
    const keys = await links.evaluateAll(items => items.map(a => a.getAttribute('aria-keyshortcuts')))
    assert.equal(keys.join(''), '1234567890-=')
    await fits()
    await page.getByRole('checkbox').tap()
    await page.keyboard.press('=')
    await page.waitForURL(base + '/stage-relay/')
    await page.locator('main').first().waitFor()
    await page.goto(base)
    await page.locator('a[href="/spin-draw/"]').tap()
    await resume(sample('moss.json'))
    const current = page.locator('#current')
    assert.equal(await current.innerText(), 'Moss')
    await tap('Next')
    assert.equal(await current.innerText(), 'Pippa')
    const download = page.waitForEvent('download')
    await tap('Save draw')
    const ticket = fs.readFileSync(await (await download).path(), 'utf8')
    const expected = JSON.parse(sample('moss.json'))
    expected.cursor++
    assert.deepEqual(JSON.parse(ticket), expected)
    await fits()
    await page.reload()
    await resume(ticket)
    assert.equal(await current.innerText(), 'Pippa')

    const restore = async text => {
      await tap('Bracket')
      await expand('Resume a bracket')
      await field('Paste a saved bracket or a Share round report').fill(text)
      await tap('Resume matches')
    }
    await page.goto(base + '/pass-the-phone/')
    await restore(sample('quarter-finals.json'))
    const title = page.locator('h1:visible')
    assert.match(await title.innerText(), /Quarter-final 4/)
    for (const name of ['River stage', 'Film club', 'River stage', 'River stage']) {
      await page.waitForTimeout(340) // Deliberate pick debounce in the game.
      await tap(name)
    }
    await expand('Share round')
    const report = await field('Share round').inputValue()
    assert.equal(report, sample('bracket.txt'))
    await fits()
    await page.reload()
    await restore(report.replace('Winner — River stage', 'Winner — Moon camp'))
    assert.match(await page.locator('[role=alert]:visible').innerText(), /winner line/)
    assert.equal(await page.locator('ol:visible').count(), 0)
    await field('Paste a saved bracket or a Share round report').fill(report)
    await tap('Resume matches')
    assert.match(await title.innerText(), /River stage/)
    await tap('Pass to the next player')
    await tap('Clear rounds and pass')
    await tap('Play Bracket')
    assert.equal(await page.locator('ol').count(), 0)
    await expand('Resume a bracket')
    assert.equal(await field('Paste a saved bracket or a Share round report').inputValue(), '')
    assert.deepEqual(errors, [])
    console.log(engine.name(), width, 'Moss to Pippa, saved file, quarter-final to winner, rejection and handoff passed')
  } finally {
    await browser.close()
  }
}

;(async () => {
  for (const engine of [chromium, webkit])
    for (const width of [320, 390, 1150]) await check(engine, width)
})().catch(e => { console.error(e); process.exitCode = 1 })
