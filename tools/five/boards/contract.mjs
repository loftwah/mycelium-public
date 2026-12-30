import {publicBoard, boardEntries, boardDraw, boardLimit, boardPath} from './upstream/artwork-board.ts'

const origin='https://composer.loftwah.com'
const format='maestro.artwork-board/1'
const question='Which artwork should we pick?'
function reject(){ throw Error('Use a board of one to four distinct public artworks from this archive.') }
function shape(o,keys){
 if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).sort().join(' ')!==keys)reject()
}
export function createBoardTools(data,catalogue){
 const records=new Map(data.filter(x=>!x.hiddenFromGallery&&!x.live).map(x=>[x.assetId,x]))
 function makeMaestroBoard(ids,slots=false){
  if(!Array.isArray(ids)||!ids.length||ids.length>boardLimit||typeof slots!=='boolean'||
    ids.some(id=>typeof id!=='string'||!(/^[a-z0-9][a-z0-9-]{0,127}$/).test(id)||id.startsWith('live-')||!records.has(id))) reject()
  const rows=ids.map(id=>records.get(id))
  const board=publicBoard(rows,ids)
  if(!board)reject()
  const pieces=rows.map(({assetId:id,title,credit,alt,revision,record})=>({id,title,credit,alt,revision,record}))
  const file={format,catalogue,slots,records:pieces.map(({id,revision,record})=>({id,revision,record}))}
  return {file,pieces,entries:boardEntries(board),question,slots,url:origin+boardPath(ids),spinUrl:ids.length>1?boardDraw(board,slots):null}
 }
 function parseMaestroLink(value){
  if(typeof value!=='string'||value.length>1200)reject()
  let u
  try{u=new URL(value.trim())}catch{reject()}
  if(u.origin!==origin||u.pathname!=='/share'||u.username||u.password||u.hash||u.searchParams.size!==1||!u.searchParams.has('board'))reject()
  return makeMaestroBoard(u.searchParams.get('board').split(','))
 }
 function resolveMaestroBoard(file){
  shape(file,'catalogue format records slots')
  if(file.format!==format||typeof file.slots!=='boolean'||!Array.isArray(file.records)||file.records.length>boardLimit)reject()
  if(file.catalogue!==catalogue)throw Error('This board uses a different archive. Reopen the picks in Share and export again.')
  const result=makeMaestroBoard(file.records.map(ref=>{
    shape(ref,'id record revision')
    const x=records.get(ref.id)
    if(!x||x.revision!==ref.revision||x.record!==ref.record)throw Error('A board entry is unavailable or changed. Review the full board in Share.')
    return ref.id
  }),file.slots)
  return result
 }
 return {makeMaestroBoard,resolveMaestroBoard,parseMaestroLink}
}
