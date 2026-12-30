// Run against the private preview. Only fixtures are sent to the loopback server.
const {chromium,webkit} = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert = require('node:assert/strict')
const browser = process.argv.includes('--webkit') ? webkit : chromium
;(async () => {
  const b = await browser.launch({executablePath: process.env.BROWSER_BINARY || undefined})
  try {
    const page = await b.newPage({viewport:{width:320,height:740},hasTouch:true,reducedMotion:'reduce'})
    page.setDefaultTimeout(6000)
    const origin = 'http://127.0.0.1:'+(Number(process.env.PREVIEW_PORT)||19476)
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin ? route.continue() : route.abort())
    const loc = selector=>page.locator(selector)
    const upload = (selector,text)=>loc(selector).setInputFiles({name:'pack.txt',mimeType:'text/plain',buffer:Buffer.from(text)})
    const open = async app => {
      await page.goto(origin+'/'+app+'/')
      await loc('main').first().waitFor()
      await page.evaluate(()=>document.fonts.ready)
      const report = await page.evaluate(()=>({
        width:document.documentElement.scrollWidth,
        small:[...document.querySelectorAll('a,summary,button,select,input,textarea')].filter(e=>e.offsetHeight && (e.offsetHeight<44 || e.offsetWidth<44)).map(e=>e.id||e.tagName)
      }))
      assert.deepEqual(report,{width:320,small:[]},app+' '+JSON.stringify(report))
      console.log(app,'320 px')
    }
    for(const app of ['cut','dock-drop','launch-kit','migration-map','this-or-that']) await open(app)
    await open('link-check')
    await loc('#head').fill('Keep this')
    await upload('#open',require('../link-check/example.json').after)
    await loc('#output').waitFor()
    await upload('#open','')
    await page.getByText(/Your edits are safe/).waitFor()
    await loc('#undo').click()
    assert.equal(await loc('#head').inputValue(),'Keep this')
    await open('sleeve')
    const list='After | Pippa | v2 | https://example.org/remix | 7 | 9\nBefore | Moss | v1 | - | | 7'
    await upload('#open',list)
    await page.getByText(/Based on Before/).waitFor()
    await upload('#open',list.split('\n')[0])
    await page.getByText(/Missing parent/).waitFor()
    assert.equal(await loc('article').count(),2)
    await open('top-nine')
    await page.getByText('Paste nine favourites').click()
    const first=await loc('#p0').inputValue()
    await loc('#paste').fill('One\nTwo\nThree\nFour\nFive\nSix\nSeven\nEight\nNine')
    await loc('#apply-list').click()
    assert.equal(await loc('#p8').inputValue(),'Nine')
    await loc('#undo').click()
    assert.equal(await loc('#p0').inputValue(),first)
    await open('pass-the-phone')
    await page.getByRole('button',{name:'Remix',exact:true}).click()
    const text=require('../pass-the-phone/src/example.json').Quiz.join('\n').replace('Moon camp','Garden')
    await upload('input[type=file]:visible',text)
    await page.waitForFunction(()=>document.getElementById('editor-Quiz').value.startsWith('Garden'))
    await upload('input[type=file]:visible','invalid')
    await page.getByText(/Your draft is unchanged/).waitFor()
    assert.equal(await loc('#editor-Quiz').inputValue(),text)
    await open('usage-explainer')
    for(const count of [4,3]){
      await loc('#expand').click()
      assert.equal(await loc('#lines li').count(),count)
    }
    assert.deepEqual(errors,[])
    console.log('Creator checks passed')
  } finally { await b.close() }
})().catch(error=>{console.error(error);process.exitCode=1})
