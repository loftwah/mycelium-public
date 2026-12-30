import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync,rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { stageKeeps } from './stage.mjs'

const root=mkdtempSync(join(tmpdir(),'kept-'))
const db=new DatabaseSync(':memory:')
try {
 const dest=join(root,'src')
 execFileSync(process.execPath,[join(import.meta.dirname,'../authority/prepare.mjs'),dest])
 stageKeeps(dest)
 const {kept}=await import(join(dest,'kept.mjs'))
 const {execute}=await import(join(dest,'database.mjs'))
 const sql={exec:(s,...args)=>{const data=db.prepare(s).all(...args);return {toArray:()=>data}}}
 const owner={kind:'member',memberId:'Moss'}, other={kind:'member',memberId:'River'},agent={kind:'agent',memberId:'Moss'}
 let now=Date.now()
 const list=(actor=owner,params={})=>kept(sql,actor,'keptDraws',params,now)
 const mark=(id,keep=true,actor=owner)=>kept(sql,actor,'bookmarkDraw',{id,keep},now)
 assert.deepEqual((await list()).items,[])
 assert.equal((await list(agent)).status,403)
 db.exec('SAVEPOINT first_reply')
 try{
  const start=(input,who=owner)=>execute(sql,who,'startSeries',input,now)
  const request={slots:true,config:JSON.stringify({question:'First reply',entries:['Morning','Afternoon'],bestOf:3}),requestId:crypto.randomUUID()}
  const normal=await start(request)
  assert.equal(normal.status,200)
  assert.deepEqual((await list()).items,[])
  const asked={...request,keepOnStart:true,requestId:crypto.randomUUID()}
  assert.equal((await start({...asked,requestId:undefined})).status,400)
  assert.equal((await start(asked,agent)).status,403)
  const [x,y]=await Promise.all([start(asked),start(asked)])
  assert.equal(x.status,200)
  assert.equal(x.record,y.record)
  const {id}=JSON.parse(x.record)
  assert.deepEqual((await list()).items.map(r=>r.id),[id])
  assert.deepEqual((await list(other)).items,[])
  assert.equal((await mark(id,false)).status,200)
  assert.equal((await start(asked)).record,x.record)
  assert.deepEqual((await list()).items,[])
  console.log('PASS opt-in first reply recovery, duplicate admission, member isolation and forget survives replay')
 }finally{db.exec('ROLLBACK TO first_reply; RELEASE first_reply')}
 const ids=[]
 for(let i=0;i<9;i++){
  const config={question:'Round '+i,entries:['Harbour','Night'],bestOf:i===8?0:1}
  const {id}=JSON.parse((await execute(sql,owner,'startSeries',{slots:i===8,config:JSON.stringify(config)},now)).record)
  ids.unshift(id)
  assert.equal((await mark(id,true,other)).status,404)
  assert.equal((await mark(id,true,agent)).status,403)
  assert.equal((await mark(id)).status,200)
  assert.equal((await mark(id)).status,200)
 }
 const first=await list()
 assert.deepEqual(first.items.map(x=>x.id),ids.slice(0,6))
 assert.deepEqual((await list(other)).items,[])
 assert.deepEqual((await list(owner,{before:first.before})).items.map(x=>x.id),ids.slice(6))
 assert.equal((await mark(ids[0],false,other)).status,404)
 const id=ids[0]
 for(const [revision,action] of ['spin','finish'].entries()){
  const r=await execute(sql,owner,'takeTurn',{id,revision,action},now)
  assert.equal(r.status,200)
 }
 const item=(await list()).items[0]
 assert.deepEqual(Object.keys(item).sort(),'bestOf count id question result slots status until'.split(' '))
 assert.equal(item.status,'completed')
 assert.equal(item.count,1)
 assert(['Harbour','Night'].includes(item.result))
 const record='b'.repeat(64),revision='c'.repeat(64)
 const board={format:'maestro.artwork-board/1',catalogue:'a'.repeat(64),slots:true,
  records:['artwork-one','artwork-two'].map(id=>({id,record,revision}))}
 const attach=(value,actor=owner)=>kept(sql,actor,'bookmarkDraw',{id,keep:true,board:JSON.stringify(value)},now)
 assert.equal((await attach(board,agent)).status,403)
 assert.equal((await attach(board,other)).status,404)
 for(const bad of [{...board,slots:false},{...board,credit:'invented'},{...board,records:[board.records[0],board.records[0]]},
   {...board,records:[]},{...board,records:[board.records[0],{...board.records[1],title:'extra'}]}]){
  assert.equal((await attach(bad)).status,400)
 }
 assert.equal((await attach(board)).status,200)
 assert.equal((await attach(board)).status,200)
 assert.equal((await attach({...board,records:[...board.records].reverse()})).status,409)
 assert.equal((await mark(id)).status,200)
 const keptItems=(await list()).items
 assert.deepEqual(JSON.parse(keptItems[0].board),board)
 assert(keptItems.slice(1).every(row=>!('board' in row)))
 assert.deepEqual((await list(other)).items,[])
 assert.equal((await mark(id,false)).status,200)
 assert.equal((await mark(id)).status,200)
 assert.equal((await list()).items[0].board,undefined)
 console.log('PASS references, older shortcuts, isolated members, agent denial, invalid shape, conflicting order and removal')
 assert.equal((await mark(id,false)).status,200)
 assert(!(await list()).items.some(x=>x.id===id))
 assert.equal((await execute(sql,owner,'currentSeries',{id},now)).status,200)
 now+=31*86400000
 assert.deepEqual((await list()).items,[])
 assert.equal((await mark(id)).status,404)
 console.log('PASS empty database, ownership, agent denial, 9 draws, paging, duplicate requests, live tally, forget and expiry')
} finally { db.close();rmSync(root,{recursive:true,force:true}) }
