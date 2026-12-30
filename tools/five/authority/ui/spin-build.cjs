const fs=require('fs'),esbuild=require('../../legacy/node_modules/esbuild'),home=require('path').resolve('../../spin/upstream'),browser=home+'/src/browser'
const dir=require('path').resolve(process.argv[2]||'bundle')+'/';fs.mkdirSync(dir,{recursive:true})
const extra=fs.readFileSync(home+'/src/miniapps/spin/App.astro','utf8').split('<script>')[1].split('</script>')[0].replaceAll('../../browser/','./')
let actions=fs.readFileSync('actions.js','utf8')+(process.argv[3]==='boards'?'\n'+fs.readFileSync('../../boards/spin.js','utf8')+'\n':'')
if(process.argv[4]==='paired')actions=require('../../boards/paired/stage.cjs').spin(actions)
const pairedDraft=process.argv[4]==='paired' && require('../../boards/paired/stage.cjs')
const resultMedia=pairedDraft && require('../../boards/paired/result.cjs')
let member=fs.readFileSync('member.js','utf8')
let roomImports='',roomBanner=''
if(pairedDraft){
 roomImports="import {spinQr} from './spin-export.mjs';import readRoomQr from '../../../../legacy/node_modules/jsqr/dist/jsQR.js';\n"
 roomBanner='/*! jsQR 1.4.0 · https://github.com/cozmo/jsQR · bundled and minified for Spin\n'+fs.readFileSync('../../legacy/node_modules/jsqr/LICENSE','utf8')+'*/'
 if(!member.includes("function foldWatch(){"))throw Error('Review room cleanup')
 member=member.replace('function foldWatch(){','function foldWatch(){endScan();')+'\n'+fs.readFileSync('../../boards/paired/room.js','utf8')
}
if(process.argv[3]==='boards'){
 // Finished receipts and member records carry no archive IDs. Clear the association
 // after validation succeeds, immediately before replacing the displayed draw.
 const detach=(src,marker)=>{
  if(src.split(marker).length!==2)throw Error('Spin restore hook changed: '+marker)
  return src.replace(marker,()=> 'detachBoard();'+marker)
 }
 actions='let detachBoard=()=>{};\n'+require('../../boards/checkpoint.cjs').actions(detach(actions,'render(record)'))
 member='let syncBookmarks=()=>{};\n'+member.replace('function syncMember(active){','function syncMember(active){syncBookmarks(active);')
 const startMarker='pendingStart={config,slots,requestId:crypto.randomUUID()}'
 if(member.split(startMarker).length!==2)throw Error("Review first draw recovery")
 member=member.replace(startMarker,"pendingStart={config,slots,requestId:crypto.randomUUID(),...(byId('keep-next')?.checked?{keepOnStart:true}:{})}")
 actions+='\n'+fs.readFileSync('../../keeps/panel.js','utf8')
 const resultSheet=fs.readFileSync('../../keeps/result.js','utf8')
 actions+='\n'+(pairedDraft?resultMedia.sheet(pairedDraft.draftResult(resultSheet)):resultSheet)
 actions+='\nlet replaceQuestion;\n'+fs.readFileSync('../../explorer/return.js','utf8')
 const resume="byId('resume-member').onclick=()=>transfer(async()=>{"
 const rendered="render(next)\n  memberStatus.textContent="
 if(member.split(resume).length!==2||member.split(rendered).length!==2)throw Error('Review the saved draw adapter')
 member=member.replace(resume,"byId('resume-member').onclick=()=>openMember()\nconst openMember=board=>transfer(async()=>{")
  .replace(rendered,(process.argv[4]==='paired'?'await ':'')+'restoreBoard({session:next,slots,board});'+rendered)

}
let html=fs.readFileSync('../../spin/start.html','utf8')
 .replace(/<div style="font:600 13px system-ui;text-align:center;padding:5px;background:#20242a;color:white">.*?<\/div>/,fs.readFileSync('controls.html','utf8'))
 .replace('<script src="./bridge.js"></script>','<script src="./connect.js"></script>')
 .replace('Anyone with the link to a spin can see the question and choices for 30 days.','Local by default. Save a series before leaving. Finished results include the question and all choices.')
 .replace('You can send the link early so friends can compare it with the code they see after you finish.','Compare it with the code in your finished result.')
if(pairedDraft)html=resultMedia.html(pairedDraft.posterHtml(pairedDraft.draftHtml(html)))
if(!html.includes('id="checkpoint"'))throw Error('controls missing')
fs.writeFileSync(dir+'index.html',html)
fs.writeFileSync(dir+'connect.js','if(window!==window.top){const s=document.createElement("script");s.src="./bridge.js";document.head.append(s)}')
const local = process.argv[3]==='boards'
 ? {stdin:{contents:require('../../boards/checkpoint.cjs').localSource(fs.readFileSync('../../spin/spin-local.ts','utf8')),resolveDir:require('path').resolve('../../spin'),loader:'ts'}}
 : {entryPoints:['../../spin/spin-local.ts']}
esbuild.buildSync({...local,bundle:true,format:'iife',platform:'browser',minify:true,outfile:dir+'local.js'})
esbuild.build({...(roomBanner?{banner:{js:roomBanner}}:{}),stdin:{contents:extra,resolveDir:browser,loader:'ts'},bundle:true,format:'esm',platform:'browser',minify:true,metafile:true,outfile:dir+'wheel.js',plugins:[{name:'local-draw',setup(build){
 if(resultMedia)build.onLoad({filter:/\/browser\/spin-(share|export)\.mjs$/},({path})=>({
  contents:resultMedia[path.endsWith('spin-share.mjs')?'dialog':'renderer'](fs.readFileSync(path,'utf8')),loader:'js'
 }))
 if(process.argv[3]==='boards')build.onLoad({filter:/\/browser\/spin-order\.mjs$/},({path})=>({
  contents:require('../../keeps/order.cjs')(fs.readFileSync(path,'utf8')),loader:'js'
 }))
 if(process.argv[3]==='boards')build.onLoad({filter:/\/(wheel-library|spin-dining)\.mjs$/},({path})=>{
  let src=fs.readFileSync(path,'utf8')
  if(path.endsWith('/lib/spin-dining.mjs')){
   const start='export function packArtwork(id, thumbnail = false) {'
   if(src.split(start).length!==2)throw Error('Review cover path')
   src=src.replace(start,start+"return '.'+baseArtwork(id,thumbnail)} function baseArtwork(id, thumbnail){")
  }
  if(path.endsWith('/wheel-library.mjs')){
   const redirect="location.assign(spinTemplate(wheel, root.dataset.display === 'slots'));"
   if(src.split(redirect).length!==2)throw Error('Review library mix')
   src=src.replace(redirect,"trigger.dispatchEvent(new CustomEvent('wheelmix',{detail:wheel}));returnToGame();")
    .replace('target.src = target.dataset.cover;', "target.src = target.dataset.cover.replace(/^\\//,'./');")
  }
  if(pairedDraft && (path.endsWith('/lib/spin-dining.mjs')||path.endsWith('/wheel-library.mjs')))src=pairedDraft.coverLookup(src,path.endsWith('/wheel-library.mjs'))
  return {contents:src,loader:'js'}
 })
 // Forward the actual one-step undo token. A label comparison cannot identify
 // an artwork when two different boards use the same titles.
 if(process.argv[3]==='boards')build.onLoad({filter:/\/spin-editor\.mjs$/},({path})=>{
  let src=require("../../wheels/stage.cjs")(fs.readFileSync(path,"utf8"))
  if(pairedDraft)src=pairedDraft.replayEditor(src)
  for(const [marker,event] of [['beforeQuickEdit = previous;','board-replace'],['showDraft(previous.draft, previous.usingDraft);','board-restore']]){
   if(src.split(marker).length!==2)throw Error('Check Spin undo integration')
   src=src.replace(marker,marker+" undo.dispatchEvent(new CustomEvent('"+event+"',{detail:previous}));")
  }
  return {contents:src,loader:'js'}
 })
 if(process.argv[3]==='boards')build.onLoad({filter:/\/spin-deck\.mjs$/},({path})=>{
  const src=fs.readFileSync(path,'utf8')
  const fixed=src.replace("new URL('/sp16/studio.js', location.origin)", "new URL('./sp16/studio.js', document.baseURI)")
    .replace("'url(/sp16/skin-' + index + '.webp)'", "'url(' + new URL('./sp16/skin-' + index + '.webp', document.baseURI).href + ')'")
    .replaceAll("'/spin-brand/", "'./spin-brand/")
  if(!fixed.includes("document.baseURI")||!fixed.includes("./spin-brand/sounds/"))throw Error('Recheck instrument paths')
  return {contents:fixed,loader:'js'}
 })
 build.onLoad({filter:/\/spin-art\.mjs$/},({path})=>{
  const src=fs.readFileSync(path,'utf8')
  const fixed=src.replace('/spin-brand/choices/','./spin-brand/choices/')
  if(fixed===src)throw Error('Spin choice asset base changed')
  return {contents:pairedDraft?pairedDraft.iconSource(fixed):fixed,loader:'js'}
 })
 build.onLoad({filter:/\/spin\.mjs$/},({path})=>{
 let src=fs.readFileSync(path,'utf8')
 .replace("  const headers = { 'X-Spin-History'", "  if (id && watching) return refreshShared(id, body); if ((!id && optIn.checked) || (id && memberId === id)) return requestMember(id, body);\n    const headers = { 'X-Spin-History'")
 .replace("fetch('/api/spin'","window.localDraw('/api/spin'")
 .replace(/^\s*history(?:\.replaceState|\[hasPreviousDraw).*;$/gm,'')
 .replace(/  const key = id => 'composer-spin-owner:'[\s\S]+?  let animating;/,'  const reduced=matchMedia("(prefers-reduced-motion: reduce)"); let session; let animating;')
 .replace(/.*localStorage\..*key\(.*\n/g,'')
 .replace(/    rememberDraw\(next\);[\s\S]+?setKept\(.+;/,'')
 .replace("isOpen || Boolean(currentId && !owner) || showingExample", "isOpen || Boolean(watching) || Boolean(currentId && !owner) || showingExample")
 .replace('    session = next;','    session = next; localUpdate(next);')
 .replace('    if (playing) return;\n    playing = true;', '    if (playing || transferring || modal.open || shareDialog.open) return;\n    playing = true; syncTransfer();')
 .replace('      playing = false;','      playing = false; syncTransfer();')
 .replace('  if (example) {\n    showResult(',()=>actions.replace('let transferring=false',()=>member+'\nlet transferring=false')+'  if (example) {\n    showResult(')
 if(process.argv[3]==='boards'){
  for(const key of ['board','boardLabels']){
    const declaration='  const '+key+' = '
    if(src.split(declaration).length!==2)throw Error('Review artwork choices: '+key)
    src=src.replace(declaration,'  let '+key+' = ')
  }
  const marker='if(session)location.assign(path);'
  if(src.split(marker).length!==2)throw Error('Review question navigation')
  src=src.replace(marker,'if(session)replaceQuestion(config);')
   .replace("get('edit-copy').href = editUrl.href;", "get('edit-copy').href = '#';")
   .replace("get('fresh-play').href=templateLink(next.config);","get('fresh-play').href='#';")
   .replace(/get\('eliminate'\)\.href=templateLink.*;/,"get('eliminate').href='#';")
 }
 if(pairedDraft)src=resultMedia.lock(pairedDraft.replay(pairedDraft.draftLinks(src)))
 // A website reload would leave the Oyster app. Use the same new draw path as the wheel.
 const replay=src.indexOf("get('spin-again').addEventListener('click'")
 const redirect=src.indexOf('if(slots && !quick){',replay)
 const launch=src.indexOf('armSound();',redirect)
 if(replay<0||redirect-replay>100||redirect<0||launch<0||!src.slice(redirect,launch).includes('location.assign('))throw Error('Replay contract changed')
 src=src.slice(0,redirect)+src.slice(launch)
 if(!src.includes('return requestMember(id, body)')||!src.includes('const saveLocal')||!src.includes('transferring || modal.open')||src.includes('rememberDraw('))throw Error('missing hook')
 return {contents:roomImports+"import {configHash,spinProgress} from '../lib/spin-protocol.mjs';\n"+src,loader:'js'}
 })
}}]}).then(r=>{if(process.env.META)fs.writeFileSync(process.env.META,JSON.stringify(Object.keys(r.metafile.inputs))) }).catch(e=>{console.error(e.message);process.exitCode=1})
