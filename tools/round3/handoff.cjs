// Run from the private evidence directory. The only browser is a fresh, local
// Playwright context. No traces, persistent profiles or saved sessions.
const fs = require('node:fs')
const assert = require('node:assert/strict')
const path = require('node:path')
const {chromium} = require('playwright')
const origin = 'http://127.0.0.1:19876'
const [folder, receipt, name, phase] = process.argv.slice(2)
assert.ok(['Spin Draw', 'Stage Relay'].includes(name))
assert.match(phase, /^[a-z0-9-]+$/)
assert.equal(fs.readFileSync(path.join(folder, '.oyster/origin'), 'utf8').trim(), origin)
const input = fs.readFileSync(receipt, 'utf8').trim()
const ticket = receipt.endsWith('.jsonl')
  ? input.split('\n').map(JSON.parse).find(x => x.installation === 'spin-draw').mcp.output.ticket
  : input
const {entries, picks, cursor} = JSON.parse(ticket)
const order = picks.map(i => entries[i])
assert.ok(cursor + 1 < order.length, 'Supply a draw with another turn available')

async function open(page) {
  await page.goto(origin)
  assert.equal(new URL(page.url()).origin, origin)
  try {
    const key = fs.readFileSync(path.join(folder, '.oyster-owner'), 'utf8').trim()
    await page.locator('input').fill(key)
    await page.locator('input').press('Enter')
  } catch {
    throw Error('Local Oyster sign-in failed')
  }
  const apps = page.getByRole('button', {name: 'Apps', exact: true})
  await apps.waitFor()
  await page.keyboard.press('Escape')
  await apps.click()
  // An open window may have the same accessible name as the launcher item.
  await page.locator('[data-maosaico-layer="popover"]')
    .getByRole('button', {name, exact: true}).click()
  for (let i = 0; i < 45; i++) {
    await page.waitForTimeout(400)
    for (const frame of page.frames()) {
      if (await frame.locator('#names').count() &&
          (await frame.locator('header').innerText()).includes(name)) return frame
    }
  }
  throw Error(name + ' did not open')
}

async function run(browser) {
  const page = await browser.newPage({viewport: {width: 1160, height: 920}})
  page.setDefaultTimeout(15000)
  const frame = await open(page)
  const button = label => frame.getByRole('button', {name: label}).first().click()
  const current = () => frame.locator('.stage b bdi').innerText()
  await frame.getByText('Paste a saved draw', {exact: true}).click()
  await frame.locator('details textarea').fill(ticket)
  await button(/Resume draw/)
  assert.equal(await current(), order[cursor])
  if (name === 'Stage Relay') {
    assert.deepEqual(await frame.locator('.call bdi').allTextContents(), order.slice(cursor+1, cursor+3))
    await button(/Start clock/)
    await page.waitForTimeout(1300)
    await button(/Pause/)
    const time = await frame.locator('[role=timer]').innerText()
    assert.match(time, /^1:2[0-9]$/)
    await page.waitForTimeout(1200)
    assert.equal(await frame.locator('[role=timer]').innerText(), time)
    await button(/Resume$/)
  }
  await button(/^Next/)
  assert.equal(await current(), order[cursor+1])
  if (name === 'Stage Relay') assert.equal(await frame.locator('[role=timer]').innerText(), '1:30')
  const download = process.argv.includes('--check-download')
    ? page.waitForEvent('download').catch(() => null)
    : null
  await button(/Save draw/)
  const saved = await frame.locator('textarea[readonly]').last().inputValue()
  assert.equal(JSON.parse(saved).cursor, cursor+1)
  assert.deepEqual(JSON.parse(saved).picks, picks)
  fs.writeFileSync(phase+'-ticket.json', saved, {flag: 'wx', mode: 0o600})
  if (download) {
    const file = await download
    assert.ok(file, 'The host did not start a file download')
    const local = await file.path()
    assert.equal(fs.readFileSync(local, 'utf8'), saved)
    await button(/Edit list/)
    await frame.locator('input[type=file]').setInputFiles({
      name: file.suggestedFilename(), mimeType: 'application/json', buffer: fs.readFileSync(local)
    })
    assert.equal(await current(), order[cursor+1])
    console.log(name, 'Downloaded JSON matches the ticket and reopened at the same turn')
  }
  await button(/^Present/)
  for (const width of [1160,390,320]) {
    await page.setViewportSize({width,height:920})
    await page.waitForTimeout(500)
    const dims = await frame.evaluate(() => [innerWidth, document.documentElement.scrollWidth])
    console.log(name, phase, width, 'frame and document widths', dims)
    assert.ok(dims[1] <= dims[0])
    await frame.locator('main').screenshot({path:phase+'-'+width+'.png'})
  }
}

;(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_BIN || undefined})
  try {
    await run(browser)
  } finally {
    await browser.close()
  }
})()
