import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {verifySpin} from '../spin/upstream/src/lib/spin-protocol.mjs'
const root=mkdtempSync(join(tmpdir(),'series-'))
try{
 const folder=join(root,'backend')
 execFileSync(process.execPath,[join(import.meta.dirname,'prepare.mjs'),folder])
 const {initialize,execute}=await import(join(folder,'database.mjs'))
 const member={kind:'member',memberId:'river'},other={kind:'member',memberId:'avery'},agent={kind:'agent',agentId:'robot'}
 const open=()=>{
  const db=new DatabaseSync(join(root,'oyster.db'))
  const sql={exec:(s,...args)=>{const rows=db.prepare(s).all(...args);return {toArray:()=>rows}}}
  initialize(sql)
  return {sql,db}
 }
 let a=open(),b=open(),now=Date.now()
 const call=(host,m,v,user=member)=>execute(host.sql,user,m,v,now)
 const data=(bestOf)=>({config:JSON.stringify({question:'Next?',entries:['River','Sam','Moss'],bestOf}),slots:true})
 assert.equal((await call(a,'startSeries',data(3),agent)).status,403)
 assert.equal((await call(a,'startSeries',data(2))).status,400)
 // Two starts racing after a lost reply must converge, without choosing a new seed.
 const requestId=crypto.randomUUID(),attempt={...data(5),requestId}
 assert.equal((await call(a,'startSeries',{...attempt,requestId:'invalid'})).status,400)
 const starts=await Promise.all([call(a,'startSeries',attempt),call(b,'startSeries',attempt)])
 assert.equal(starts[0].status,200)
 assert.deepEqual(starts[0],starts[1])
 const firstId=JSON.parse(starts[0].record).id
 assert.notEqual(firstId,requestId)
 assert.equal(a.sql.exec('SELECT count(*) AS n FROM composer_spin_sessions').toArray()[0].n,1)
 assert.equal((await call(a,'startSeries',{...attempt,slots:false})).status,409)
 assert.equal((await call(a,'startSeries',{...data(3),requestId})).status,409)
 assert.notEqual(JSON.parse((await call(a,'startSeries',attempt,other)).record).id,firstId)
 assert.equal((await call(a,'startSeries',attempt,agent)).status,403)
 const advanced=await call(a,'takeTurn',{id:firstId,revision:0,action:'spin'})
 a.db.close();a=open()
 assert.equal((await call(a,'startSeries',attempt)).record,advanced.record)
 now+=31*86400000
 assert.notEqual(JSON.parse((await call(b,'startSeries',attempt)).record).id,firstId)
 assert.equal(a.sql.exec('SELECT count(*) AS n FROM composer_spin_starts').toArray()[0].n,1)
 console.log('PASS concurrent creation, one commitment, member separation, conflicts, reopen and expiry')
 for(const bestOf of [3,0,1,21]){
  const created=await call(a,'startSeries',data(bestOf))
  assert.equal(created.status,200)
  let r=JSON.parse(created.record)
  const id=r.id
  assert(!r.seed&&!r.owner)
  assert.equal((await call(b,'shareReceipt',{id})).status,409)
  assert.equal((await call(b,'currentSeries',{id},other)).status,404)
  assert.equal((await call(b,'takeTurn',{id,revision:0,action:'spin'},other)).status,404)
  const issue=()=>call(a,'shareReceipt',{id,live:true})
  const watch=(ticket,user=other)=>call(b,'watchSeries',{ticket},user)
  assert.equal((await call(b,'shareReceipt',{id,live:true},other)).status,404)
  const staleLive=await issue()
  now+=900001
  assert.equal((await watch(staleLive.ticket)).status,404)
  const revoked=await issue()
  assert.equal((await call(a,'revokeReceipt',{id})).status,200)
  assert.equal((await watch(revoked.ticket)).status,404)
  const live=await issue()
  assert.equal((await watch(live.ticket,agent)).status,403)
  assert.equal((await call(b,'receipt',{ticket:live.ticket},agent)).status,404)
  while(r.status==='open'){
   const viewed=await watch(live.ticket)
   assert.equal(viewed.slots,true)
   assert.deepEqual(JSON.parse(viewed.record),r)

   const revision=r.revision
   const input={id,revision,action:bestOf===0&&revision===5?'finish':'spin'}
   assert.equal((await call(b,'takeTurn',input,agent)).status,403)
   const pair=await Promise.all([call(a,'takeTurn',input),call(b,'takeTurn',input)])
   assert.deepEqual(pair.map(x=>x.status).sort(),[200,409])
   assert.equal(pair[0].record,pair[1].record)
   a.db.close();a=open()
   const recovered=await call(a,'currentSeries',{id})
   assert.equal(recovered.record,pair[0].record)
   assert.equal(recovered.slots,true)
   assert.equal((await call(a,'takeTurn',input)).status,409)
   r=JSON.parse(recovered.record)
   assert.equal(r.revision,revision+1)
   assert(!r.owner&&!r.owner_hash)
   if(r.status==='open')assert(!r.seed)
  }
  assert(await verifySpin(r))
  assert.deepEqual(JSON.parse((await watch(live.ticket)).record),r)
  assert.equal((await call(b,'receipt',{ticket:live.ticket},agent)).status,404)
  assert.equal((await issue()).status,409)
  const old=await call(b,'shareReceipt',{id})
  assert.equal((await watch(live.ticket)).status,404)
  assert.deepEqual(JSON.parse((await watch(old.ticket)).record),r)
  const {ticket}=await call(a,'shareReceipt',{id})
  const read=()=>call(b,'receipt',{ticket},agent)
  assert.equal((await call(a,'receipt',old,agent)).status,404)
  assert.deepEqual(JSON.parse((await read()).record),r)
  assert.equal((await call(b,'revokeReceipt',{id},other)).status,404)
  now+=900001
  assert.equal((await read()).status,404)
  const latest=await call(b,'shareReceipt',{id})
  assert.equal((await call(a,'revokeReceipt',{id})).status,200)
  assert.equal((await call(b,'receipt',latest,agent)).status,404)
  console.log('Verified',bestOf,'rounds',r.rounds.length,'revision',r.revision)
  now+=31*86400000
  assert.equal((await call(b,'currentSeries',{id})).status,404)
 }
 await call(a,'startSeries',data(3))
 assert.equal(a.sql.exec('SELECT * FROM composer_spin_sessions').toArray().length,1)
 assert.equal(a.sql.exec('SELECT * FROM composer_spin_open_rounds').toArray().length,0)
 const start=await call(a,'startSeries',data(0))
 const {id}=JSON.parse(start.record)
 // Populate a long existing tally, then check read pagination and revision drift.
 const insert=a.db.prepare('INSERT INTO composer_spin_open_rounds VALUES (?,?,?,?)')
 for(let i=0;i<1300;i++)insert.run(id,i,i%3,now)
 const first=await call(a,'currentSeries',{id})
 assert.equal(first.revision,1300)
 assert(first.next>0)
 const shared=await call(a,'shareReceipt',{id,live:true})
 const view={ticket:shared.ticket}
 const head=await call(b,'watchSeries',view,other)
 assert.equal(head.record,first.record)
 const rest={...view,offset:head.next,atRevision:head.revision}
 const tail=await call(b,'watchSeries',rest,other)
 assert.equal(JSON.parse(head.record+tail.record).rounds.rows.length,1300)
 const part=await call(b,'currentSeries',{id,offset:first.next,atRevision:first.revision})
 assert.equal(JSON.parse(first.record+part.record).rounds.rows.length,1300)
 insert.run(id,1300,1,now)
 assert.equal((await call(b,'watchSeries',rest,other)).status,409)
 await call(a,'revokeReceipt',{id})
 assert.equal((await call(b,'watchSeries',rest,other)).status,404)
 assert.equal((await call(a,'currentSeries',{id,offset:first.next,atRevision:1300})).status,409)
 console.log('Long history, page assembly and revision mismatch passed')
 a.db.close();b.db.close()
 console.log('Two SQLite connections, reopen, stale replay, member isolation, agent denial, rotation, expiry, revoke and cascade passed')
}finally{rmSync(root,{recursive:true,force:true})}
