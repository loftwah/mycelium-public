// The host supplies the identity. A member cannot choose another member's namespace.
// SQLite compares the revision in the original Spin write statement, even if
// another browser advances while the worker awaits the commitment calculation.
import {createSpin, readSpin, advanceSpin, purgeExpiredSpins} from './spin-session.ts'
import {validateSpinConfig,secretHash, randomSecret, spinIdPattern, spinSecretPattern} from './spin-protocol.mjs'
import {schema} from './schema.mjs'

const missing=()=>({status:404,error:'This draw is unavailable.'})
const memberKey=member=>'oyster-member:'+member
export function initialize(sql){
  for(const statement of schema)sql.exec(statement)
  sql.exec(`CREATE TABLE IF NOT EXISTS composer_spin_starts (
    request_hash TEXT PRIMARY KEY,
    session_id TEXT NOT NULL UNIQUE REFERENCES composer_spin_sessions(id) ON DELETE CASCADE
  )`)
}
function database(sql, actor, slots=false){
  const state={changed:false,startKey:null,reused:null}
  const service={
    prepare(statement){
      return {bind(...args){
        return {
          first:()=>sql.exec(statement,...args).toArray()[0]??null,
          all:()=>({results:sql.exec(statement,...args).toArray()}),
          async run(){
            if(statement.startsWith('INSERT INTO composer_spin_sessions')){
              // No bearer owner credential in a URL, browser file or database.
              args[1]=await secretHash(memberKey(actor.memberId),args[0])
              statement=statement.replace('created_at,expires_at) VALUES (?,?,?,?,?,?,?,?)',
                'created_at,expires_at,slots) VALUES (?,?,?,?,?,?,?,?,?)')
              args.push(Number(slots))
              // No await between lookup, insertion and mapping in this SQLite actor.
              // A concurrent retry may have finished while we prepared the commitment.
              if(state.startKey){
                const prior=sql.exec('SELECT session_id FROM composer_spin_starts WHERE request_hash=?',state.startKey).toArray()[0]
                if(prior){
                  state.reused=prior.session_id
                  return {meta:{changes:0}}
                }
                sql.exec(statement,...args)
                sql.exec('INSERT INTO composer_spin_starts(request_hash,session_id) VALUES (?,?)',state.startKey,args[0])
                return {meta:{changes:1}}
              }
            }
            sql.exec(statement,...args)
            const changes=sql.exec('SELECT changes() AS n').toArray()[0].n
            state.changed=changes===1
            return {meta:{changes}}
          }
        }
      }}
    }
  }
  return {service,state}
}
import {encodeSpinHistory,historyFormat} from './spin-history.mjs'
const encode=session=>JSON.stringify(encodeSpinHistory(session,historyFormat))
async function dispatch(sql,actor,method,input,now){
  if(method==='startSeries'&&actor.kind==='member')initialize(sql)
  else if(!sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='composer_spin_sessions'").toArray().length)return missing()
  const {service,state}=database(sql,actor,input.slots)
  if(method==='receipt'){
    if(!spinSecretPattern.test(input.ticket))return missing()
    const digest=await secretHash(input.ticket,'result-only')
    const target=sql.exec("SELECT id FROM composer_spin_sessions WHERE result_hash=? AND result_until>? AND expires_at>? AND status='completed'",digest,now,now).toArray()[0]
    if(!target)return missing()
    const record=await readSpin(service,target.id,now)
    return record?.status==='completed'?{status:200,record:encode(record)}:missing()
  }
  if(actor.kind!=='member'||!actor.memberId)return {status:403,error:'Sign in as a member to manage a series.'}
  if(method==='watchSeries'){
    if(!spinSecretPattern.test(input.ticket))return missing()
    // Live invitations are never accepted by the advertised receipt tool.
    const live=await secretHash(input.ticket,'member-watch')
    const result=await secretHash(input.ticket,'result-only')
    const target=sql.exec("SELECT id,slots FROM composer_spin_sessions WHERE (result_hash=? OR (result_hash=? AND status='completed')) AND result_until>? AND expires_at>?",live,result,now,now).toArray()[0]
    if(!target)return missing()
    const record=await readSpin(service,target.id,now)
    if(!record||record.status==='open'&&'seed' in record)return missing()
    return {status:200,record:encode(record),slots:!!target.slots}
  }
  if(method==='startSeries'){
    let value
    try{value=JSON.parse(input.config)}catch{return {status:400,error:'Check your choices.'}}
    if(input.requestId!==undefined){
      if(typeof input.requestId!=='string'||!spinIdPattern.test(input.requestId))return {status:400,error:'Invalid start request.'}
      state.startKey=await secretHash(memberKey(actor.memberId),'start:'+input.requestId)
    }
    await purgeExpiredSpins(service,now)
    const created=await createSpin(service,value,now)
    if(!created)return {status:400,error:'Check your choices.'}
    if(state.reused){
      const prior=await dispatch(sql,actor,'currentSeries',{id:state.reused},now)
      if(prior.status!==200)return prior
      if(prior.slots!==!!input.slots||JSON.stringify(JSON.parse(prior.record).config)!==JSON.stringify(validateSpinConfig(value))){
        return {status:409,error:'This start request belongs to different choices.'}
      }
      return prior
    }
    return {status:200,record:encode(created.session),slots:input.slots}
  }
  const id=input.id
  if(!spinIdPattern.test(id))return missing()
  const hash=await secretHash(memberKey(actor.memberId),id)
  const row=sql.exec('SELECT status,slots FROM composer_spin_sessions WHERE id=? AND owner_hash=? AND expires_at>?',id,hash,now).toArray()[0]
  if(!row)return missing()
  if(method==='shareReceipt'){
    if(input.live===true?row.status!=='open':row.status!=='completed')return {status:409,error:'Check the current draw before sharing.'}
    const ticket=randomSecret()
    const digest=await secretHash(ticket,input.live===true?'member-watch':'result-only')
    sql.exec('UPDATE composer_spin_sessions SET result_hash=?, result_until=min(expires_at,?) WHERE id=? AND owner_hash=?',digest,now+900000,id,hash)
    return {status:200,ticket}
  }
  if(method==='revokeReceipt'){
    sql.exec('UPDATE composer_spin_sessions SET result_hash=NULL,result_until=NULL WHERE id=? AND owner_hash=?',id,hash)
    return {status:200}
  }
  const slots=!!row.slots
  if(method==='currentSeries'){
    const record=await readSpin(service,id,now)
    return record?{status:200,record:encode(record),slots}:missing()
  }
  if(method!=='takeTurn'||!['spin','finish','abandon'].includes(input.action)||!Number.isSafeInteger(input.revision)||input.revision<0)return {status:400,error:'Invalid turn.'}
  const r=await advanceSpin(service,id,memberKey(actor.memberId),input.revision,input.action,now)
  if(!r.session)return {status:r.status,error:'This turn is unavailable.'}
  const response={slots,record:encode(r.session)}
  return state.changed?{status:200,...response}:{status:409,error:'The series has changed. Review the latest turn.',...response}
}

// The Oyster response limit covers the outer RPC envelope, including JSON escaping.
// Re-check authorisation and revision on each page. Never retry a write to read a page.
export async function execute(sql,actor,method,input,now=Date.now()){
 const reply=await dispatch(sql,actor,method,input,now)
 if(!reply.record)return reply
 const {record}=reply
 const offset=input.offset??0
 if(!offset&&record.length<=32000)return reply
 const {revision,id}=JSON.parse(record)
 if(offset&&(input.atRevision!==revision||offset>=record.length))return {status:409,error:'Draw changed. Reopen the latest revision.'}
 const end=offset+32000
 return {...reply,id,revision,record:record.slice(offset,end),...(end<record.length?{next:end}:{})}
}
