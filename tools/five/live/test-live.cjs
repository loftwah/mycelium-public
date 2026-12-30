const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{once}=require('node:events')
const {chromium,webkit}=require('playwright')
const {DatabaseSync}=require('node:sqlite')
const db=new DatabaseSync(':memory:')
const sql={exec:(s,...args)=>{const rows=db.prepare(s).all(...args);return {toArray:()=>rows}}}
const root=path.resolve(process.env.ORIGINALS,'projects/share/bundle')
const calls=[],errors=[]
let execute,a,b,origin,stopUpload=false,breakFile=false
const server=require('node:http').createServer((req,res)=>{
 const f=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'))
 if(!f.startsWith(root+'/')||req.method!=='GET'||!fs.existsSync(f)||!fs.statSync(f).isFile())return res.writeHead(404).end()
 const type={'.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg'}[path.extname(f)]||'application/octet-stream'
 res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'})
 fs.createReadStream(f).pipe(res)
})
const count=m=>calls.filter(c=>c===m).length
async function fresh(browser,member='reader',width=1150){
 const p=await browser.newPage({viewport:{width,height:width===390?850:940},serviceWorkers:'block'})
 p.setDefaultTimeout(7500)
 p.on('pageerror',e=>{errors.push(e.name);console.log('error',e.message.slice(0,160))})
 await p.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(u.origin===origin&&r.request().method()==='GET')return r.continue()
  errors.push('network');return r.abort()
 })
 const caller={actor:{kind:'member',memberId:member},role:member==='owner'?'owner':'member'}
 await p.exposeFunction('callShare',async(method,input)=>{
  calls.push(method)
  if(stopUpload&&method==='putPart'&&input.index===1)return {status:503}
  try{
   const result=await execute(sql,caller,method,input)
   if(method==='readPart'&&breakFile&&input.index===0)result.bytes='A'.repeat(40000)
   return result
  }catch(e){console.log('db error',e.message.slice(0,120));throw e}
 })
 await p.goto(origin)
 await p.waitForSelector('#library')
 await idle(p)
 return p
}
const idle=p=>p.waitForFunction(()=>!document.querySelector('.local-browser').inert)
const shot=(p,name)=>p.screenshot({path:name+'.jpg',type:'jpeg',quality:83})
const download=async(p,btn)=>{
 const got=p.waitForEvent('download')
 await p.click(btn);return fs.readFileSync(await(await got).path())
}
const importFile=async(p,text)=>{
 await p.setInputFiles('.local-browser input[type=file]',{name:'review.json',mimeType:'application/json',buffer:text})
 await idle(p)
}
const open=async p=>{
 await p.click('.live-card')
 await p.waitForSelector('#download-image:enabled')
}
const close=p=>p.click('.proof[open] header button')
async function run(){
 const backend=path.resolve(process.argv[2]||path.join(__dirname,'../live/backend/database.mjs'))
 execute=(await import(backend)).execute
 server.listen(0,'127.0.0.1');await once(server,'listening');origin='http://127.0.0.1:'+server.address().port
 a=await chromium.launch();b=await webkit.launch()
 const owner=await fresh(a,'owner')
 // Deterministic multichunk PNG test chart. No user content or remote sources.
 const png=Buffer.from(await owner.evaluate(()=>{
  const c=document.createElement('canvas');c.width=800;c.height=420
  const ctx=c.getContext('2d')
  for(let i=0;i<420;i++)for(let j=0;j<800;j++){
   ctx.fillStyle='hsl('+Math.floor(182+110*Math.sin(Math.hypot(i-160,j-500)/75))+',70%,49%)'
   ctx.fillRect(j,i,1,1)
  }
  ctx.fillStyle='#10131b';ctx.fillRect(24,24,296,88)
  ctx.fillStyle='#f5ff7b';ctx.font='700 40px monospace';ctx.fillText('TEST / 01',48,82)
  return c.toDataURL().split(',')[1]
 }),'base64')
 const parts=Math.ceil(png.length/30000)
 assert(parts>1)
 console.log('Fictional colour chart',png.length,'bytes,',parts,'parts')
 await owner.click('#add-artwork')
 await owner.setInputFiles('#image-file',{name:'sample.png',mimeType:'image/png',buffer:png})
 await owner.fill('#image-title','Colour test 01')
 await owner.fill('#image-credit','Fictional test studio')
 await owner.fill('#image-alt','A blue and purple test chart with curved bands.')
 await owner.fill('#image-rights','For testing in this installation only.')
 await owner.click('#review-upload')
 await owner.waitForSelector('#confirm-rights')
 assert(await owner.isDisabled('#confirm-upload'))
 assert.equal(count('beginArtwork'),0)
 await shot(owner,'owner-review')
 await owner.check('#confirm-rights')
 stopUpload=true
 await owner.click('#confirm-upload')
 await owner.waitForFunction(()=>document.querySelector('#confirm-upload').disabled&&!document.querySelector('#review-upload-pane').inert)
 assert.equal(count('discardArtwork'),1)
 assert.equal(db.prepare('SELECT count(*) AS n FROM share_uploads').get().n,0)
 console.log('No writes before owner confirmation. Interrupted transfer discarded.')
 stopUpload=false;await owner.check('#confirm-rights');await owner.click('#confirm-upload')
 await owner.waitForSelector('.live-card')
 assert.equal(count('approveArtwork'),1)
 await shot(owner,'owner-gallery')
 const reader=await fresh(b,'reader',390)
 assert(!await reader.isVisible('#add-artwork'))
 assert.equal(await reader.locator('.live-card').count(),1)
 assert.equal(count('readPart'),0)
 await shot(reader,'reader-gallery')
 await open(reader)
 assert.equal(count('readPart'),parts)
 assert(!await reader.isVisible('#show-withdraw'))
 await shot(reader,'reader-proof')
 assert.deepEqual(await download(reader,'#download-image'),png)
 assert.equal(count('readPart'),2*parts)
 await reader.click('#add-pick')
 await reader.waitForSelector('.proof[open]',{state:'hidden'})
 await reader.click('#save-shelf');await idle(reader)
 assert.match(await reader.innerText('#library-status'),/version 1/)
 const list=await download(reader,'#save-list')
 assert.equal(JSON.parse(list).format,'mycelium-local-list-v2')
 console.log('Member fetched every part independently for preview and download. Exact bytes matched.')
 const second=await fresh(a)
 await second.click('#load-shelf');await idle(second)
 assert.equal(await second.innerText('#shelf'),'Shortlist (1)')
 assert.equal(await second.locator('.live-card').count(),1)
 await second.click('#save-shelf');await idle(second)
 assert.match(await second.innerText('#library-status'),/version 2/)
 await reader.click('#save-shelf');await idle(reader)
 assert.match(await reader.innerText('#library-status'),/changed/)
 console.log('Independent browser restored member list. Older version rejected.')
 const other=await fresh(a,'other')
 await other.click('#load-shelf');await idle(other)
 assert.equal(await other.innerText('#shelf'),'Shortlist (0)')
 const before=count('library')
 await importFile(other,list)
 assert(count('library')>before)
 assert.equal(await other.innerText('#shelf'),'Shortlist (1)')
 breakFile=true;await other.click('.live-card')
 await other.getByText(/Unable to verify/).waitFor()
 assert(await other.isDisabled('#download-image'))
 breakFile=false
 console.log('Other member list isolated. Imported IDs rechecked and damaged bytes blocked.')
 await open(reader)
 await open(owner)
 await owner.click('#show-withdraw')
 assert.equal(count('withdrawArtwork'),0)
 await owner.click('#confirm-withdraw')
 await owner.waitForSelector('.proof[open]',{state:'hidden'})
 const reads=count('readPart')
 let downloads=0;reader.on('download',()=>downloads++)
 await reader.click('#download-image')
 await reader.getByText(/Unable to verify/).waitFor()
 assert.equal(count('readPart'),reads)
 assert.equal(await reader.locator('.proof[open] img:visible').count(),0)
 assert.equal(downloads,0)
 await close(reader)
 await reader.click('#refresh-library');await idle(reader)
 await importFile(reader,list)
 assert.equal(await reader.innerText('#shelf'),'Shortlist (0)')
 assert.match(await reader.innerText('#exceptions'),/Withdrawn/)
 assert.equal(await reader.locator('#exceptions button').count(),0)
 await reader.locator('#exceptions').scrollIntoViewIfNeeded()
 await shot(reader,'removed')
 await second.click('#load-shelf');await idle(second)
 assert.equal(await second.innerText('#shelf'),'Shortlist (0)')
 assert.match(await second.innerText('#exceptions'),/Withdrawn/)
 assert.equal(db.prepare('SELECT count(*) AS n FROM share_chunks').get().n,0)
 assert.equal(count('readPart'),reads)
 console.log('Owner withdrawal blocked stale open preview download, file import and member list. Zero residual byte rows.')
 assert.deepEqual(errors,[])
 console.log('PASS · no remote requests or page errors')
}
run().catch(e=>{console.log(e.stack.slice(0,900));process.exitCode=1}).finally(async()=>{await a?.close();await b?.close();server.close();db.close()})
