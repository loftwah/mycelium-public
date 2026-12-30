const {chromium,webkit}=require("playwright"),assert=require("node:assert/strict"),fs=require("node:fs")
const rid=JSON.parse(fs.readFileSync(process.argv[2])).releaseId
async function visit(engine){
 const browser=await engine.launch()
 try{
 const {page,f,call}=await require(process.env.LINKAROOIE_HOST).open(browser,rid)
 assert.equal(new URL(page.url()).origin,'http://127.0.0.1:19625')
 page.setDefaultTimeout(7000)
 const visits=[]
 await page.context().route('https://example.org/**',async route=>{
 const req=route.request()
 visits.push([req.url(),req.headers().referer])
 await route.fulfill({contentType:'text/html',body:'<h1>Destination</h1>'})
 })
 const before=await call('loadProfile',{})
 assert(before.status===200&&!before.profile&&!before.shownHandle)
 const handle='linktest'+Date.now()
 const profile=await f.evaluate(handle=>{
 const p=window.linkarooie.blank()
 Object.assign(p.config,{title:'Lark Studio',handle,website:'https://example.org/about'})
 p.cards=['published','draft','hidden'].map((status,i)=>({id:crypto.randomUUID(),title:'Concert '+i,group:'Music',status,description:'A song from the coast.',icon:'music',pinned:i===0,url:'https://example.org/concert/'+i+'?date=friday#show'}))
 p.tags=[{id:crypto.randomUUID(),label:'Concert',description:'Hall',citationURL:'https://example.org/source',citationLabel:'Session',relatedURL:'https://example.org/credit',relatedLabel:'Program',status:'published'}]
 p.achievements=[{id:crypto.randomUUID(),title:'First broadcast',description:'A set at the harbour.',date:'2024-02-29',icon:'star',url:'https://example.org/radio',status:'published'}]
 return p
 },handle)
 const save=await call('saveProfile',{profile,version:before.version})
 assert.equal(save.status,200,save.error)
 let show
 try{
 show=await call('showProfile',{version:save.version})
 assert.equal(show.status,200)
 await page.setViewportSize({width:engine===webkit?390:1280,height:850})
 await f.fill('#lk-find input',handle)
 await f.press('#lk-find input','Enter')
 const root=f.locator('dialog[open] .lk-reader')
 await root.locator('[data-gallery-id]').first().waitFor()
 const links=root.locator('a')
 const expected=[profile.config.website,profile.cards[0].url,profile.cards[0].url,profile.tags[0].citationURL,profile.tags[0].relatedURL,profile.achievements[0].url]
 assert.deepEqual((await links.evaluateAll(as=>as.map(a=>a.href))).sort(),expected.sort())
 assert(await links.evaluateAll(as=>as.every(a=>a.target==='_blank'&&a.relList.contains('noopener')&&a.relList.contains('noreferrer')&&a.referrerPolicy==='no-referrer')))
 assert.equal(await root.locator('a[rel~=me]').count(),1)
 assert(await root.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
 const preview=root.locator('[data-gallery-id] [data-reader-preview]').first()
 await preview.click()
 assert.equal(await root.locator('[data-reader-detail] textarea').inputValue(),profile.cards[0].url)
 await root.getByText('Close preview',{exact:true}).click()
 assert(await preview.evaluate(e=>document.activeElement===e))
 await root.locator('[data-reader-tag] summary').first().click()
 assert.deepEqual(visits,[])
 for(let i=0;i<expected.length;i++){
 const a=links.nth(i),url=await a.getAttribute('href')
 const [popup]=await Promise.all([page.context().waitForEvent('page',{timeout:5000}),i%2?a.press('Enter'):a.click()])
 await popup.waitForLoadState('domcontentloaded')
 assert.equal(popup.url(),url)
 assert(await popup.evaluate(()=>window.opener===null&&document.referrer===''))
 assert.deepEqual(visits.at(-1),[url.split('#')[0],undefined])
 await popup.close()
 }
 assert.equal(visits.length,6)
 console.log(engine.name(),rid,'PASS published links, preview, focus and isolated navigation')
 }finally{
 const own=await call('loadProfile',{})
 assert.equal(own.profile?.config.handle,handle)
 assert.equal(own.version,show?.version??save.version)
 const hidden=own.shownHandle?await call('hideProfile',{version:own.version}):own
 assert.equal((await call('clearProfile',{version:hidden.version})).status,200)
 console.log('PASS fixture cleared')
 }
 }finally{await browser.close()}
}
visit(chromium).then(()=>visit(webkit)).catch(e=>{console.error(e);process.exitCode=1})
