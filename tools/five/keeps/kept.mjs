// Bookmarks only. Scores and choices stay in the original expiring session.
import {secretHash,spinIdPattern} from './spin-protocol.mjs'
import {readSpin} from './spin-session.ts'

// A kept board holds archive references only. Spin resolves display metadata
// from its installed catalogue and checks the draw order again at open time.
function validBoard(text,slots){
 if(typeof text!=='string'||text.length>2048)return false
 const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
 const shape=(v,k)=>v&&typeof v==='object'&&Object.keys(v).sort().join(' ')===k
 try{
  const board=JSON.parse(text)
  if(!shape(board,'catalogue format records slots')||board.format!=='maestro.artwork-board/1'||
    board.slots!==!!slots||!hash(board.catalogue))return false
  const rows=board.records
  return Array.isArray(rows)&&rows.length>=2&&rows.length<=4&&
    rows.every(r=>shape(r,'id record revision')&&typeof r.id==='string'&&
     /^[a-z0-9][a-z0-9-]{0,127}$/.test(r.id)&&!r.id.startsWith('live-')&&hash(r.revision)&&hash(r.record))&&
    new Set(rows.map(r=>r.id)).size===rows.length
 }catch{return false}
}
const hasBoard=sql=>sql.exec('PRAGMA table_info(spin_bookmarks)').toArray().some(c=>c.name==='board')

export async function kept(sql,actor,method,input,now=Date.now()){
 if(actor?.kind!=='member'||!actor.memberId)return {status:403}
 const list=method==='keptDraws'
 const missing={status:404}
 const owner='oyster-member:'+actor.memberId
 const shelf=await secretHash(owner,'spin-bookmarks-v1')
 if(list){
  if(!sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='spin_bookmarks'").toArray().length)
   return {status:200,items:[]}
  const rows=sql.exec(`SELECT ${hasBoard(sql)?"b.board":"NULL AS board"},b.position,s.id,s.owner_hash,s.slots FROM spin_bookmarks b
    JOIN composer_spin_sessions s ON s.id=b.draw_id
    WHERE b.shelf=? AND b.position<? AND s.expires_at>? ORDER BY b.position DESC LIMIT 7`,
    shelf,input.before??Number.MAX_SAFE_INTEGER,now).toArray()
  const items=[]
  const db={prepare:s=>({bind:(...a)=>({
    first:()=>sql.exec(s,...a).toArray()[0]??null,
    all:()=>({results:sql.exec(s,...a).toArray()})
  })})}
  for(const row of rows.slice(0,6)){
   if(row.owner_hash!==await secretHash(owner,row.id))return missing
   const draw=await readSpin(db,row.id,now)
   if(!draw)return missing
   items.push({...(validBoard(row.board,row.slots)?{board:row.board}:{}),id:draw.id,slots:!!row.slots,question:draw.config.question,status:draw.status,
    count:draw.rounds.length,bestOf:draw.config.bestOf,until:draw.expiresAt,
    result:draw.status==='completed'?(draw.winner<0?'Tie':draw.config.entries[draw.winner]):''})
  }
  return {status:200,items,...(rows.length>6?{before:rows[5].position}:{})}
 }
 if(method!=='bookmarkDraw'||!spinIdPattern.test(input.id)||typeof input.keep!=='boolean')return {status:400}
 const hash=await secretHash(owner,input.id)
 if(!sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='composer_spin_sessions'").toArray().length||
    !sql.exec('SELECT 1 FROM composer_spin_sessions WHERE id=? AND owner_hash=? AND expires_at>?',input.id,hash,now).toArray().length)return missing
 prepareShelf(sql)
 if(input.board!==undefined){
  if(!input.keep)return {status:400}
  const session=sql.exec('SELECT slots FROM composer_spin_sessions WHERE id=?',input.id).toArray()[0]
  if(!validBoard(input.board,session.slots))return {status:400}
  if(!hasBoard(sql))sql.exec('ALTER TABLE spin_bookmarks ADD COLUMN board TEXT')
  const board=JSON.stringify(JSON.parse(input.board))
  sql.exec(`INSERT INTO spin_bookmarks (shelf,draw_id,board) VALUES (?,?,?)
    ON CONFLICT(draw_id) DO UPDATE SET board=excluded.board
    WHERE spin_bookmarks.shelf=excluded.shelf AND spin_bookmarks.board IS NULL`,shelf,input.id,board)
  const row=sql.exec('SELECT board FROM spin_bookmarks WHERE shelf=? AND draw_id=?',shelf,input.id).toArray()[0]
  if(row?.board!==board)return {status:409}
 }else if(input.keep)sql.exec('INSERT OR IGNORE INTO spin_bookmarks (shelf,draw_id) VALUES (?,?)',shelf,input.id)
 else sql.exec('DELETE FROM spin_bookmarks WHERE shelf=? AND draw_id=?',shelf,input.id)
 return {status:200}
}

export function prepareShelf(sql){
 sql.exec(`CREATE TABLE IF NOT EXISTS spin_bookmarks (
    position INTEGER PRIMARY KEY AUTOINCREMENT,
    shelf TEXT NOT NULL,
    draw_id TEXT NOT NULL UNIQUE REFERENCES composer_spin_sessions(id) ON DELETE CASCADE)`)
 sql.exec('CREATE INDEX IF NOT EXISTS spin_shelf ON spin_bookmarks(shelf,position)')
}
