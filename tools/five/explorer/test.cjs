const fs=require('node:fs'),assert=require('node:assert/strict')
// Supply a fresh, authenticated installed frame with a reduced-motion page.
// Run with touch and 390 px for Slots, then desktop for Wheel.
module.exports=async function check({page,f,phone,tag,verifySpin,spinPresetById}){
 page.setDefaultTimeout(13000)
 const shot=n=>page.screenshot({path:tag+'-'+n+'.jpg'})
 const click=async s=>phone?f.tap(s):f.click(s)
 const spin=async()=>{
 await click('[data-spin-now]')
 await f.waitForSelector('[data-spin-again]:visible:enabled')
 return f.innerText('[data-result]')
 }
 const list=()=>f.locator('[data-control=label]').evaluateAll(a=>a.map(e=>e.value))
 const preset=async id=>{
 await click('[data-browse-wheels]')
 await f.fill('[data-library] input[type=search]',id==='game'?'game night':'sitcoms')
 const card='[data-library] [data-id="'+id+'"]'
 await f.waitForSelector(card);await f.locator(card+' img').evaluate(i=>{i.loading='eager';return i.decode()})
 await shot('library');await click(card)
 }
 const url=f.url()
 if(phone){await click('[data-view=slots]');if(await f.isVisible('[data-game-skip]'))await click('[data-game-skip]')}
 step='pick'
 const first=await spin()
 await click('[data-quick-preset=game]')
 assert.equal(new URL(f.url()).pathname,new URL(url).pathname)
 assert.equal(await f.inputValue('[name=question]'),'What should we play?')
 assert.equal((await list()).length,6)
 assert(await f.isVisible('[data-spin-now]'))
 await shot('returned')
 const [dl]=await Promise.all([page.waitForEvent('download'),click('#save-previous')])
 const saved=JSON.parse(fs.readFileSync(await dl.path()))
 assert(await verifySpin(saved))
 assert.equal(saved.config.entries[saved.winner],first)
 console.log('PASS quick preset after result, original verified receipt retained')
 step='library'
 await spin()
 assert(!await f.isVisible('#save-previous'))
 await preset('sitcoms')
 assert.equal(new URL(f.url()).pathname,new URL(url).pathname)
 const shows=await list()
 assert.deepEqual(shows,spinPresetById.sitcoms.entries)
 console.log('PASS library after second draw with decoded art, correct sitcoms')
 step='eliminate'
 const winner=await spin()
 await click('[data-eliminate]')
 assert.deepEqual(await list(),shows.filter(x=>x!==winner))
 console.log('PASS removed only the winning show')
 step='edit copy'
 await spin()
 await click('[data-edit-copy]')
 await f.waitForSelector('[data-wheel-editor][open]')
 assert.deepEqual(await list(),shows.filter(x=>x!==winner))
 await f.fill('[name=question]','What next?');await click('[data-editor-done]')
 const second=await spin()
 await click('[data-fresh-play]')
 assert.equal(await f.inputValue('[name=question]'),'What next?')
 assert((await list()).includes(second))
 console.log('PASS edit copy, change question and replay same choices')
 step='replace'
 await spin();await click('[data-new-wheel]')
 await f.waitForSelector('[data-wheel-editor][open]')
 await click('[data-editor-done]')
 await click('[data-quick-chains]')
 if(!await f.isVisible('[name=bestOf]'))await click('[data-wheel-options]')
 await f.selectOption('[name=bestOf]','5')
 await click('[data-spin-now]')
 await f.waitForSelector('[data-draw]:visible:enabled')
 const savedId=await f.textContent('[data-commitment]')
 await click('[data-quick-preset=weekend]')
 assert.equal(await f.textContent('[data-commitment]'),savedId)
 assert(await f.isVisible('[data-draw]'));assert.equal(new URL(f.url()).pathname,new URL(url).pathname)
 await shot('protected')
 console.log('PASS new wheel and in-progress series protected')
}
