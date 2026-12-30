const {open}=require(process.env.PAPERWORK_HOST),fs=require('fs'),assert=require('node:assert/strict')
const [r,where,name]=process.argv.slice(2),engine=require('playwright')[name]
;(async()=>{
 const b=await engine.launch()
 try{
 const {page,f,errors,traffic}=await open(b,r,where,name==='webkit'?390:1180)
 const out=r+'/'+where+'/'+name
 fs.mkdirSync(out,{recursive:true})
 await f.setInputFiles('#pdf-file','hundred.pdf')
 await f.waitForSelector('#page[data-rendered="0"]')
 await page.context().setOffline(true)
 await f.click('#organise')
 await f.waitForFunction(()=>document.querySelectorAll('#sheet-grid button').length===100)
 assert(await f.isDisabled('#add-files'))
 assert(await f.isDisabled('#duplicate-page'))
 await f.fill('#sheet-range','100,1,50,100')
 await f.click('#sheet-preview')
 await f.waitForSelector('#copy-stage canvas')
 await page.screenshot({path:out+'/hundred.jpg'})
 const [d]=await Promise.all([page.waitForEvent('download'),f.click('#copy-download')])
 await d.saveAs(out+'/ends.pdf')
 await f.fill('#sheet-range','')
 const [a]=await Promise.all([page.waitForEvent('download'),f.click('#sheet-save')])
 await a.saveAs(out+'/hundred.pdf')
 assert(!traffic.some(x=>!x[1]));assert.deepEqual(errors,[])
 console.log('PASS 100 pages, capped additions, repeated extraction, full copy offline')
 }finally{await b.close()}
})().catch(e=>{console.log(e.stack.slice(0,320));process.exitCode=1})
