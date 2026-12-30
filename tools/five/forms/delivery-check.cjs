const fs=require('node:fs'),assert=require('node:assert/strict'),{open}=require(process.env.PAPERWORK_HOST)
const [base,where,name]=process.argv.slice(2)
const engine=require('playwright')[name]
const out=base+'/'+where+'/'+name
fs.mkdirSync(out,{recursive:true})
const fixture=process.env.PAPERWORK_FIXTURES+'/'
const source=fixture+'paperwork-lab-interactive-mixed.pdf'
;(async()=>{
const b=await engine.launch()
let step='open',active
try{
const x=await open(b,base,where,name==='webkit'?390:1280)
active=x.page
const {page,f,traffic,errors,dialogs}=x
const l=s=>f.locator(s).first(),click=s=>l(s).click(),shot=n=>page.screenshot({path:out+'/'+n+'.jpg'})
const dl=async(selector,file)=>{
 const [d]=await Promise.all([page.waitForEvent('download',{timeout:15000}),click(selector)])
 await d.saveAs(out+'/'+file)
 console.log('download',file,fs.statSync(out+'/'+file).size)
}
const reject=()=>f.evaluate(()=>{window.actualSave=window.saveToHost;window.saveToHost=async()=>{throw Error('simulated rejection')}})
const restore=()=>f.evaluate(()=>{window.saveToHost=window.actualSave;delete window.actualSave})
const check=(selector,str)=>f.waitForFunction(([s,v])=>document.querySelector(s)?.textContent.includes(v),[selector,str],{timeout:8500})
await f.setInputFiles('#pdf-file',source)
const field=l('[data-field=full_name]')
await field.waitFor()
await page.context().setOffline(true)
page.setDefaultTimeout(10000)
await field.fill('Casey Example')
await field.press('Tab')
if(where==='local'){
 step='refuse'
 await reject();await click('#save');await check('#status','not confirmed')
 assert.equal(await l('#document-state').getAttribute('data-state'),'failed')
 assert.equal(await field.inputValue(),'Casey Example')
 await shot('reject')
 for(const mode of ['download-original','page-png']){
  await click('#more-actions');await click('#'+mode);await check('#status','not confirmed')
  await f.waitForFunction(()=>!document.querySelector('#save').disabled)
 }
 await restore()
 console.log('PASS rejected save, PNG and original leave edits intact')
}
step='retry'
await dl('#save','completed.pdf')
await f.waitForSelector('#document-state[data-state=download-started]')
await click('#more-actions');await click('#open-completed');await f.waitForSelector('#copy-stage canvas')
await click('#copy-back')
await click('#more-actions');await dl('#download-original','original.pdf')
assert(fs.readFileSync(source).equals(fs.readFileSync(out+'/original.pdf')))
await click('#more-actions');await dl('#page-png','page.png')
step='print'
if(!await l('#print').isVisible())await click('#more-actions');await click('#print');await f.waitForSelector('#save-print-file')
await shot('print');await click('#print-fallback');await f.waitForSelector('#copy-stage canvas');assert.equal(await f.locator('#copy-position option').count(),4);await f.selectOption('#copy-position','3');await f.waitForSelector('#copy-stage canvas');await shot('last-page');await dl('#copy-download','preview.pdf');await f.waitForSelector('#copy-preview',{state:'hidden'})
if(where==='local'){await reject();await click('#save-print-file');await check('#status','not confirmed');await restore()}
await dl('#save-print-file','print.pdf')
await check('#status','downloaded PDF')
await field.fill('Casey Example 2');await field.press('Tab')
await f.waitForSelector('#save-print-file',{state:'detached'})
console.log('PASS original unchanged and print file cleared on edit')
step='pages'
await click('#organise');await f.waitForSelector('#sheet-grid canvas')
await click('#sheet-grid button:nth-child(2)');await click('#range-pick')
assert.equal(await f.inputValue('#sheet-range'),'2')
await f.selectOption('#move-page','0')
assert.equal(await f.inputValue('#sheet-range'),'1')
await click('#remove-page');await click('#sheet-save');await check('#sheet-status','chosen page was removed')
await click('#sheet-undo');await click('#sheet-undo')
assert.equal(await f.inputValue('#sheet-range'),'2')
await f.fill('#sheet-range','')
await f.setInputFiles('#extra-files','running-order.pdf')
const count=n=>f.waitForFunction(n=>document.querySelectorAll('#sheet-grid button').length===n,n)
await count(6)
await click('#turn-page');await f.selectOption('#move-page','0')
await click('#duplicate-page');await click('#remove-page');await click('#sheet-undo');await count(7)
await click('#sheet-redo');await count(6)
await f.setInputFiles('#extra-files',{name:'bad.pdf',mimeType:'application/pdf',buffer:Buffer.from('bad')})
await check('#sheet-status','recognise');await count(6)
await f.fill('#sheet-range','9');await click('#sheet-save');await check('#sheet-status','Use page numbers')
await f.fill('#sheet-range','1-2,6')
await shot('pages')
assert(await l('#organiser').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
step='preview'
await click('#sheet-preview');await f.waitForSelector('#copy-stage canvas')
await click('#copy-next');await f.waitForSelector('#copy-stage canvas')
assert.equal(await f.inputValue('#copy-position'),'1')
await click('#copy-zoom');await click('#copy-prev');await f.waitForSelector('#copy-stage canvas')
if(where==='local'){
 await reject();await click('#copy-download');await check('#copy-delivery-error','not confirmed')
 assert(await l('#copy-preview').isVisible());await shot('reject-preview');await restore()
}
await dl('#copy-download','range.pdf')
await f.waitForSelector('#copy-preview',{state:'hidden'})
await f.fill('#sheet-range','1,1');await dl('#sheet-save','twice.pdf')
await f.fill('#sheet-range','1');await f.selectOption('#sheet-format','compact');await dl('#sheet-save','compact.pdf')
await f.fill('#sheet-range','');await f.selectOption('#sheet-format','standard')
if(where==='local'){
 await reject();await click('#sheet-save');await check('#sheet-status','not confirmed')
 await click('#organiser-close');await f.waitForSelector('#keep-sheet');await click('#keep-sheet')
 await restore();console.log('PASS preview retry, unsaved plan protected')
}
step='all'
await dl('#sheet-save','all.pdf')
await click('#organiser-close');await f.waitForSelector('#organiser',{state:'hidden'})
assert.equal(await field.inputValue(),'Casey Example 2')
assert.deepEqual(dialogs,[]);assert.deepEqual(errors,[]);assert(!traffic.some(x=>!x[1]))
console.log('PASS move, selected range, duplicate, rotate, undo, redo, merge, preview, compact and all',JSON.stringify(traffic))
await page.close()
step='reopen'
const z=await open(b,base,where,1000)
active=z.page
await z.f.setInputFiles('#pdf-file',out+'/completed.pdf')
await z.f.waitForSelector('[data-field=full_name]')
assert.equal(await z.f.inputValue('[data-field=full_name]'),'Casey Example')
console.log('PASS reopened in separate context')
} catch(e){console.log('FAIL',step,e.stack.slice(0,430));if(active)await active.screenshot({path:out+'/failure.jpg'}).catch(()=>{});process.exitCode=1}finally{await b.close()}
})()
