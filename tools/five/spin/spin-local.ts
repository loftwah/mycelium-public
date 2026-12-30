import {createSpin,readSpin,advanceSpin} from './upstream/src/lib/spin-session.ts'
const sessions=new Map()
const db:any={prepare:(sql:string)=>({bind:(...a:any[])=>({
 async first(){const row=sessions.get(a[0]);return row&&row.expires_at>a[1]?{...row}:null},
 async all(){if(!sql.includes('composer_spin_open_rounds'))throw Error('Unknown selection');return {results:sessions.get(a[0]).history.slice(0,a[1])}},
 async run(){
 let changes=0
 if(sql.startsWith('INSERT INTO composer_spin_sessions')){
 const [id,owner_hash,seed,config,config_hash,commitment,created_at,expires_at]=a
 sessions.set(id,{id,owner_hash,seed,config,config_hash,commitment,created_at,expires_at,rounds:'[]',history:[],status:'open',revision:0});changes=1
 }else{
 const open=sql.startsWith('INSERT INTO composer_spin_open_rounds')
 if(!open&&!sql.startsWith('UPDATE composer_spin_sessions'))throw Error('Unknown operation')
 const [id,revision,now]=a.slice(-3),r=sessions.get(id)
 if(r&&r.revision===revision&&r.status==='open'&&r.expires_at>now){
 if(open) r.history.push({round_index:a[0],winner:a[1],spun_at:a[2]})
 else [r.rounds,r.status]=a
 r.revision++;changes=1
 }}
 return {meta:{changes}}
 }
})})}
window.localDraw=async(url,opts)=>{
 const id=new URL(url,location.href).searchParams.get('id'),v=opts?.body?JSON.parse(opts.body):null,now=Date.now()
 if(!id){const result=await createSpin(db,v,now);return result?Response.json(result):Response.json({error:'Invalid choices'},{status:400})}
 const r=v?await advanceSpin(db,id,v.owner,v.revision,v.action,now):{status:200,session:await readSpin(db,id,now)}
 return r.session?Response.json({session:r.session}):Response.json({error:'This draw belongs to a different session.'},{status:r.status===200?404:r.status})
}

// Keep the original committed sequence. Transfer only the draw, never its owner credential.
import {randomSecret, secretHash, spinLifetimeDays, verifySpin, spinProgress, openSpinMode} from './upstream/src/lib/spin-protocol.mjs'
const format='composer.spin-checkpoint/1'
const utf8=new TextEncoder()
const bytes=(n:number)=>crypto.getRandomValues(new Uint8Array(n))
function pack(data:Uint8Array){
 let s=''
 for(let i=0;i<data.length;i+=8192)s+=String.fromCharCode(...data.subarray(i,i+8192))
 return btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
function unpack(s:string) {
 if(typeof s!=='string'||!s||/[^a-zA-Z0-9_-]/.test(s))throw Error()
 const data=Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
 if(pack(data)!==s)throw Error()
 return data
}
const keyFor=(code:string)=>{
 if(code.length!==43)throw Error()
 return crypto.subtle.importKey('raw',unpack(code),'AES-GCM',false,['encrypt','decrypt'])
}
const params=(iv:Uint8Array)=>({name:'AES-GCM',iv,additionalData:utf8.encode(format)})
const fields=(v:any,list:string)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(' ')===list
const iso=(s:string)=>typeof s==='string'&&new Date(s).toISOString()===s
async function check(record:any,open:boolean){
 if(!fields(record,'commitment config configHash expiresAt id revision rounds seed status tieBreak totals version winner')||
    !iso(record.expiresAt)||!Array.isArray(record.rounds)||
    !record.rounds.every((r:any)=>fields(r,'at eligible index tieBreak winner')&&iso(r.at))||
    (record.status==='open')!==open)throw Error()
 // A legal unfinished prefix is exactly what verifySpin checks for an abandoned draw.
 if(!await verifySpin(open?{...record,status:'abandoned'}:record))throw Error()
 const extra=!open&&(record.status==='abandoned'||record.config.bestOf===openSpinMode)?1:0
 if(record.revision!==record.rounds.length+extra||
    record.tieBreak!==spinProgress(record.config,record.rounds).tieBreak)throw Error()
 return record
}
window.checkReceipt=(receipt:any)=>check(receipt,false)
window.freezeSpin=async(id:string,revision:number,owner:string,slots:boolean)=>{
 const row=sessions.get(id)
 if(!row||row.revision!==revision||row.status!=='open'||row.owner_hash!==await secretHash(owner,id))throw Error()
 const session=await readSpin(db,id,Date.now())
 if(!session||session.revision!==revision)throw Error()
 const plain=utf8.encode(JSON.stringify({draw:{...session,seed:row.seed},slots}))
 if(plain.length>2000000)throw RangeError()
 const code=pack(bytes(32)),iv=bytes(12)
 const data=await crypto.subtle.encrypt(params(iv),await keyFor(code),plain)
 return {code,file:JSON.stringify({format,iv:pack(iv),data:pack(new Uint8Array(data))})}
}
window.thawSpin=async(text:string,code:string)=>{
 const f=JSON.parse(text)
 if(!fields(f,'data format iv')||f.format!==format||f.iv?.length!==16)throw Error()
 const data=await crypto.subtle.decrypt(params(unpack(f.iv)),await keyFor(code.trim()),unpack(f.data))
 if(data.byteLength>2000000)throw Error()
 const v=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data))
 if(!fields(v,'draw slots')||typeof v.slots!=='boolean')throw Error()
 const d=await check(v.draw,true)
 const expires_at=Date.parse(d.expiresAt),created_at=expires_at-spinLifetimeDays*86400000
 if(expires_at<=Date.now())throw RangeError()
 if(created_at>Date.now()+300000||d.rounds.some(r=>Date.parse(r.at)<created_at||Date.parse(r.at)>=expires_at))throw Error()
 const owner=randomSecret(),owner_hash=await secretHash(owner,d.id)
 const tally=d.config.bestOf===openSpinMode
 const row={id:d.id,owner_hash,seed:d.seed,config:JSON.stringify(d.config),config_hash:d.configHash,
  commitment:d.commitment,created_at,expires_at,rounds:JSON.stringify(tally?[]:d.rounds),
  history:tally?d.rounds.map(r=>({round_index:r.index,winner:r.winner,spun_at:Date.parse(r.at)})):[],
  status:'open',revision:d.revision}
 if(sessions.has(d.id))throw Error()
 sessions.set(d.id,row)
 const session=await readSpin(db,d.id,Date.now())
 if(!session){sessions.delete(d.id);throw RangeError()}
 return {owner,session,slots:v.slots}
}
