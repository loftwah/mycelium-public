// Local, isolated UI contract fixture. No Oyster account, networking or persistent data.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{once}=require('node:events')
const {chromium,webkit}=require('playwright')
const root=path.resolve(process.argv[2]||'bundle')
const {DatabaseSync}=require('node:sqlite')
const db=new DatabaseSync(':memory:')
const sql={exec:(s,...args)=>{const rows=db.prepare(s).all(...args);return {toArray:()=>rows}}}
const actor={kind:'agent',agentId:'local-fixture'}
let execute,backendRoot
const rows=new Map(),calls=[],issues=[]
const expectKeys=(input,fields)=>assert.equal(Object.keys(input).sort().join(' '),fields)
const call=member=>async(method,input)=>{
 calls.push(method)
 try{
  if(method==='startSeries'){
   expectKeys(input,'config requestId slots')
   expectKeys(JSON.parse(input.config),'bestOf entries question')
   assert.equal(typeof input.slots,'boolean')
  }else if(method==='watchSeries')expectKeys(input,'ticket')
  else if(method==='shareReceipt'&&input.live)expectKeys(input,'id live')
  else expectKeys(input,method==='takeTurn'?'action id revision':'id')
  const reply=await execute(sql,{kind:'member',memberId:member},method,input)
  if(reply.record){
   const session=JSON.parse(reply.record)
   rows.set(session.id,{session,slots:reply.slots})
  }
  return reply
 }catch(error){issues.push(error.name);return {status:400}}
}
const server=require('node:http').createServer((req,res)=>{
 const f=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/\/$/,'/index.html'))
 if(!f.startsWith(root+'/')||req.method!=='GET'||!fs.existsSync(f)||!fs.statSync(f).isFile())return res.writeHead(404).end()
 const type={'.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg'}[path.extname(f)]||'application/octet-stream'
 res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'})
 fs.createReadStream(f).pipe(res)
})
let a,b,origin
async function fresh(browser,member='one',width=1160){
 const p=await browser.newPage({viewport:{width,height:width===390?844:920},reducedMotion:'reduce',serviceWorkers:'block'})
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>{issues.push(e.name);console.log(e.name,e.message.slice(0,60))})
 await p.route('**/*',r=>{
  const url=new URL(r.request().url())
  if(url.origin===origin&&r.request().method()==='GET'&&!url.pathname.startsWith('/api/'))return r.continue()
  issues.push('network');return r.abort()
 })
 await p.exposeFunction('callSpin',call(member))
 await p.goto(origin)
 await p.waitForSelector('#save-member')
 assert(!await p.isChecked('#save-member'))
 return p
}
const shot=(p,name)=>p.screenshot({path:name+'.jpg',type:'jpeg',quality:85})
const idle=p=>p.waitForFunction(()=>!document.querySelector('#copy-id').disabled)
const resume=async(p,id)=>{
 await p.click('#lookup-member');await p.fill('#member-id',id)
 await p.click('#resume-member');await idle(p)
}
const spin=async(p,button='draw')=>{await p.click('[data-'+button+']');await idle(p)}
const score=p=>p.innerText('[data-scores]')
const mode=async(p,n)=>p.selectOption('select[name=bestOf]',String(n))
async function run(){
 backendRoot=fs.mkdtempSync(path.resolve('spin-fixture-'))
 const backend=path.join(backendRoot,'db')
 require('node:child_process').execFileSync(process.execPath,[path.resolve(process.argv[3]||path.join(__dirname,'../prepare.mjs')),backend])
 const storage=await import(path.join(backend,'database.mjs'))
 storage.initialize(sql)
 execute=storage.execute
 server.listen(0,'127.0.0.1');await once(server,'listening')
 origin='http://127.0.0.1:'+server.address().port
 a=await chromium.launch();b=await webkit.launch()
 const local=await fresh(a)
 await spin(local,'spin-now');await local.click('[data-view=slots]');await spin(local,'spin-again')
 assert.equal(calls.length,0)
 console.log('default local wheel and Play again sent no bridge calls')
 for(const [browser,width] of [[a,1160],[b,390]]){
  const interrupted=await fresh(browser,'one',width)
  await mode(interrupted,5)
  if(width===390)await interrupted.click('[data-view=slots]')
  if(await interrupted.isVisible('[data-game-skip]'))await interrupted.click('[data-game-skip]')
  await interrupted.check('#save-member')
  await interrupted.evaluate(()=>{
   const host=window.callSpin
   window.callSpin=async(method,input)=>{
    const response=await host(method,input)
    if(method==='startSeries'){
     window.callSpin=host
     throw Error('lost first response')
    }
    return response
   }
  })
  const rowCount=rows.size
  await spin(interrupted,'spin-now')
  assert.match(await interrupted.innerText('#member-status'),/Start unconfirmed/)
  assert.equal(rows.size,rowCount+1)
  const unconfirmed=[...rows.keys()].at(-1)
  await spin(interrupted,'spin-now')
  assert.equal(await interrupted.inputValue('#draw-id'),unconfirmed)
  assert.equal(rows.size,rowCount+1)
  console.log('PASS lost start reply, original ID, one saved game',width)
  const saved=await interrupted.inputValue('#draw-id')
  assert.equal(rows.get(saved).session.revision,1)
  await interrupted.evaluate(()=>{
   const host=window.callSpin
   let lost=true,offline=true
   window.callSpin=async(method,input)=>{
    if(method==='takeTurn'){
     if(lost){lost=false;await host(method,input)}
     throw Error('no reply')
    }
    if(method==='currentSeries'&&offline){offline=false;throw Error('offline')}
    return host(method,input)
   }
  })
  await spin(interrupted)
  assert.equal(rows.get(saved).session.revision,2)
  assert.match(await interrupted.innerText('#member-status'),/may have counted/)
  await shot(interrupted,'uncertain-'+width)
  const check=async()=>{await interrupted.click('#check-score');await idle(interrupted)}
  await check()
  assert(await interrupted.isVisible('#check-score'))
  const before=calls.length
  if(width===390)await spin(interrupted,'auto')
  else await check()
  assert.deepEqual(calls.slice(before),['currentSeries'])
  assert.match(await interrupted.innerText('#member-status'),/Saved score restored/)
  assert(!await interrupted.isVisible('#check-score'))
  await spin(interrupted)
  await check()
  assert.match(await interrupted.innerText('#member-status'),/Score unchanged/)
  assert.equal(rows.get(saved).session.revision,2)
  await interrupted.close()
  console.log('PASS lost reply, offline read, read-only reconciliation and unsent turn',width)
 }
 const p=await fresh(a)
 await mode(p,3);await p.check('#save-member')
 await shot(p,'opt-in')
 await spin(p,'spin-now')
 console.log('first turn',calls,await p.innerText('#member-status'))
 const id=await p.inputValue('#draw-id')
 assert.equal(rows.get(id).session.revision,1)
 assert(!await p.isVisible('#checkpoint'))
 const q=await fresh(b,'one',390)
 await resume(q,id)
 assert.equal(await score(p),await score(q))
 await shot(q,'restored')
 await spin(p)
 await spin(q,'auto')
 assert.equal(rows.get(id).session.revision,2)
 assert.equal(await score(p),await score(q))
 assert.match(await q.innerText('[data-error]'),/score is up to date/)
 await shot(q,'stale')
 console.log('stale automatic advance stopped and score refreshed, revision 2')
 await spin(q,'auto')
 assert.equal(rows.get(id).session.status,'completed')
 await q.click('#share-result')
 assert.match(await q.innerText('#member-sharing'),/15 minutes/)
 assert(!calls.includes('shareReceipt'))
 await shot(q,'consent')
 await q.click('#confirm-sharing');await idle(q)
 const ticket=await q.inputValue('#share-ticket')
 const receiptRead=await execute(sql,actor,'receipt',{ticket})
 assert.equal(receiptRead.status,200)
 assert.equal((await execute(sql,actor,'receipt',{ticket},Date.now()+901000)).status,404)
 assert.deepEqual(JSON.parse(receiptRead.record),rows.get(id).session)
 assert.equal((await execute(sql,actor,'takeTurn',{id,revision:rows.get(id).session.revision,action:'spin'})).status,403)
 console.log('agent read matched final result, advance denied, expiry enforced')
 assert.equal(await q.getAttribute('#share-ticket','type'),'password')
 await q.click('#close-sharing')
 await q.waitForFunction(()=>!document.querySelector('#share-ticket').value)
 const receipt=q.waitForEvent('download')
 await q.click('#local-save')
 const result=JSON.parse(fs.readFileSync(await(await receipt).path(),'utf8'))
 assert.deepEqual(result,rows.get(id).session)
 assert(await (await import('../../spin/upstream/src/lib/spin-protocol.mjs')).verifySpin(result))
 assert(!JSON.stringify(result).includes(ticket))
 console.log('completed receipt verified, code required explicit confirmation and remained separate')
 const other=await fresh(b,'two')
 await resume(other,id)
 assert.match(await other.innerText('#member-status'),/unavailable/)
 assert(!await other.isVisible('#share-result'))
 const reopen=await fresh(a)
 await resume(reopen,id)
 await reopen.click('#revoke-result');await idle(reopen)
 assert.equal((await execute(sql,actor,'receipt',{ticket})).status,404)
 console.log('different member denied by fixture, same member reopened and revoked')
 await reopen.waitForFunction(()=>{const icons=[...document.querySelectorAll('[data-scores] img')];return icons.length>0&&icons.every(img=>img.complete&&img.naturalWidth>0)})
 const count=calls.length
 await reopen.click('[data-view=slots]');await spin(reopen,'spin-again')
 assert.equal(calls.length,count)
 assert(await reopen.isVisible('#checkpoint'))
 console.log('choice icons loaded. Member replay required fresh opt-in and stayed local')
 const reels=await fresh(a)
 await mode(reels,0)
 await reels.click('[data-view=slots]')
 if(await reels.isVisible('[data-game-skip]'))await reels.click('[data-game-skip]')
 await reels.check('#save-member')
 await spin(reels,'spin-now')
 const tally=await reels.inputValue('#draw-id')
 assert(rows.get(tally).slots)
 assert.equal(rows.get(tally).session.config.bestOf,0)
 const next=await fresh(b,'one',390)
 await resume(next,tally)
 assert.equal(await next.getAttribute('[data-spin]','data-display'),'slots')
 await spin(next)
 await spin(reels,'finish')
 assert.equal(rows.get(tally).session.status,'open')
 await spin(next,'finish')
 assert.equal(rows.get(tally).session.status,'completed')
 console.log('reels tally resumed. Stale finish blocked and current revision finished')
 const abort=await fresh(a)
 await mode(abort,3);await abort.check('#save-member')
 await spin(abort,'spin-now')
 abort.once('dialog',d=>d.accept())
 await spin(abort,'abandon')
 assert.equal(rows.get(await abort.inputValue('#draw-id')).session.status,'abandoned')
 assert(!await abort.isVisible('#share-result'))
 console.log('abandoned series has no sharing action')
 const driver=await fresh(a)
 await mode(driver,5);await driver.check('#save-member')
 await spin(driver,'spin-now')
 const draw=await driver.inputValue('#draw-id')
 const issue=async()=>{
  await driver.click('#share-result')
  await driver.click('#confirm-sharing');await idle(driver)
  const code=await driver.inputValue('#share-ticket')
  assert.equal(code.length,64)
  await driver.click('#close-sharing')
  return code
 }
 const enter=async(viewer,code)=>{
  await viewer.click('#watch-toggle')
  await viewer.fill('#watch-code',code)
  await viewer.click('#watch-open');await idle(viewer)
 }
 const spectator=await fresh(b,'two',390)
 const code=await issue()
 await enter(spectator,code)
 assert.equal(await score(spectator),await score(driver))
 for(const key of ['[data-draw]','[data-auto]','[data-abandon]','#checkpoint','#share-result','#revoke-result','#copy-id'])
   assert(!await spectator.isVisible(key),key)
 assert.equal(await spectator.inputValue('#watch-code'),'')
 await spin(driver)
 const liveCount=calls.length
 await spin(spectator,'refresh')
 assert.deepEqual(calls.slice(liveCount),['watchSeries'])
 assert.equal(await score(spectator),await score(driver))
 await driver.click('#revoke-result');await idle(driver)
 await spin(spectator,'refresh')
 assert.match(await spectator.innerText('#member-status'),/revoked/)
 assert.equal(rows.get(draw).session.revision,2)
 const viewer=await fresh(b,'two',390)
 await enter(viewer,await issue())
 await spin(driver,'auto')
 await spin(viewer,'refresh')
 assert.equal(await score(viewer),await score(driver))
 assert.equal(rows.get(draw).session.status,'completed')
 const end=calls.length
 await spin(viewer,'stage-replay')
 assert.equal(calls.length,end)
 const reader=await fresh(a,'two')
 await enter(reader,await issue())
 assert.equal(await score(reader),await score(driver))
 assert(!await reader.isVisible('#share-result'))
 console.log('PASS separate members, live score, revoke, finish and replay without a turn')
 assert.deepEqual(issues,[])
 console.log('PASS, no unexpected bridge parameters, page errors or remote requests')
}
run().catch(e=>{console.error(e.name,e.stack.split('\n').filter(x=>x.includes('test-member.cjs:')));process.exitCode=1}).finally(async()=>{await a?.close();await b?.close();server.close();db.close();if(backendRoot)fs.rmSync(backendRoot,{recursive:true,force:true})})
