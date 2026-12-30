const layoutWall=mountMasonry(grid)
const savedView=document.createElement('details')
savedView.id='archive-view'
savedView.innerHTML=`<summary>Archive view</summary>
<p>Keep this search, page, order, size and pinned archive posters for your Oyster account. This replaces your last view and opens on your next visit. Files include your search and archive pins. They leave out shortlists and private uploads.</p>
<div class="view-actions" style="display:flex;gap:8px;flex-wrap:wrap"><button id="keep-view" disabled>Keep view</button><button id="recall-view" disabled>Reopen</button><button id="forget-view" disabled>Forget view</button></div>
<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button id="view-file-save">Save view file</button><button id="view-file-open">Open view file</button><input id="view-file" hidden type="file" accept=".json"></div>
<output role="status"></output>`
nav.append(savedView)
const keepView=find('keep-view'),recallView=find('recall-view'),forgetView=find('forget-view')
const viewMessage=savedView.querySelector('output')
const ids=data.map(item=>item.assetId),viewFields=['art','project','sort','category','orientation','tag']
const control=name=>form.elements.namedItem(name)
let loadingView=true,viewRevision=null,remembered=null,changedView=false,startedView=false
function updateView(){
 savedView.hidden=shelf||scope.value==='live'||scope.value==='liked'||scope.value==='related'
 keepView.disabled=loadingView||!grid.childElementCount
 forgetView.disabled=loadingView||viewRevision===null
 recallView.disabled=loadingView||!remembered
}
function viewData(){
 const cursor=id=>id?ids.indexOf(id):-1
 return {schema:'maestro.archive-view/v1',catalogue,scope:scope.value,viewFields:viewFields.map(name=>control(name).value),seed:shuffleSeed,
  visible:[...grid.children].map(tile=>cursor(tile.dataset.artworkId)),compact:grid.hasAttribute('data-sheet-view'),pins:[...pair].filter(id=>ids.includes(id)).map(cursor),
  pages:[...stack,after].map(cursor)}
}
function validView(v){
 const index=n=>Number.isInteger(n)&&n>=0&&n<ids.length
 return v?.schema==='maestro.archive-view/v1'&&Object.keys(v).sort().join(' ')==='catalogue compact pages pins schema scope seed viewFields visible'&&
  Array.isArray(v.visible)&&v.visible.length>0&&v.visible.length<=24&&v.visible.every(index)&&
  new Set(v.visible).size===v.visible.length&&v.catalogue===catalogue&&typeof v.compact==='boolean'&&
  [...scope.options].some(o=>o.value===v.scope&&v.scope!=='live'&&v.scope!=='liked'&&v.scope!=='related')&&
  Array.isArray(v.viewFields)&&v.viewFields.length===viewFields.length&&v.viewFields.every((value,i)=>
   typeof value==='string'&&!(i===2&&value==='similar')&&(i===0?value.length<=512:[...control(viewFields[i]).options].some(o=>o.value===value)))&&
  (v.viewFields[2]==='random'?typeof v.seed==='string'&&/^[a-f0-9]{8}$/.test(v.seed):v.seed==='')&&
  Array.isArray(v.pages)&&v.pages.length<=Math.ceil(data.length/24)&&new Set(v.pages).size===v.pages.length&&v.pages[0]===-1&&v.pages.slice(1).every(index)&&
  Array.isArray(v.pins)&&new Set(v.pins).size===v.pins.length&&v.pins.length<=2&&v.pins.every(index)
}
function fieldsRestore(v){
 viewFields.forEach((k,i)=>control(k).value=v.viewFields[i])
 scope.value=v.scope
 shuffleSeed=v.seed
 stack=v.pages.map(i=>ids[i]||'')
 after=stack.pop()
 pair.clear()
 for(const i of v.pins)pair.add(ids[i])
 if(v.compact!==grid.hasAttribute('data-sheet-view'))density.click()
}
function applyView(v,fromFile=false){
 if(!validView(v)){viewMessage.textContent='This saved view belongs to another archive or needs repair. Your filters are unchanged.';return}
 if(v.scope==='full'&&v.visible.some(i=>!data[i].full)){
  viewMessage.textContent='A saved original is unavailable. Your filters are unchanged.'
  return
 }
 const before=viewData(),oldPins=[...pair]
 clearTimeout(timer)
 timer=null
 shelf=false
 fieldsRestore(v)
 render()
 if(JSON.stringify(viewData().visible)!==JSON.stringify(v.visible)){
  fieldsRestore(before)
  pair.clear()
  for(const id of oldPins)pair.add(id)
  render()
  viewMessage.textContent='The saved page no longer matches. Your filters are unchanged.'
  return
 }
 viewMessage.textContent=fromFile?'File opened. Your saved account view is unchanged.':'Saved view opened.'
 savedView.querySelector('summary').textContent='Archive view · restored'
}
for(const event of ['input','click','keydown'])document.addEventListener(event,e=>{if(e.isTrusted)changedView=true},true)
async function readView(){
 if(startedView)return
 startedView=true
 try{
  const result=await window.archiveView('read')
  viewRevision=result?.revision??null
  remembered=result?.value
  if(remembered&&!changedView)applyView(remembered)
 }catch{
  viewMessage.textContent='Account storage is unavailable. Reopen Share to try again.'
  return
 }
 loadingView=false
 updateView()
}
function flushSearch(){
 if(timer){clearTimeout(timer);timer=null;reset()}
}
async function changeView(remove){
 if(loadingView)return
 if(!remove)flushSearch()
 const next=remove?null:viewData()
 if(next&&!validView(next)){viewMessage.textContent='Check your search and filters before saving.';return}
 loadingView=true
 updateView()
 try{
  const result=await window.archiveView(remove?'reset':'write',viewRevision,next)
  viewRevision=remove?null:result.revision
  remembered=next
  savedView.querySelector('summary').textContent=remove?'Archive view':'Archive view · kept'
  viewMessage.textContent=remove?'Saved view forgotten. Your current page stays open.':'View saved to your account.'
 }catch(err){
  viewMessage.textContent=err.code==='conflict'?'Another window changed this view. Reopen Share to review it.':'Could not save that change. Reopen Share to check your view.'
  return
 }
 loadingView=false
 updateView()
}
keepView.onclick=()=>changeView(false)
forgetView.onclick=()=>changeView(true)
recallView.onclick=()=>applyView(remembered)

const fileView=find('view-file')
find('view-file-open').onclick=()=>fileView.click()
fileView.onchange=async()=>{
 const file=fileView.files[0]
 fileView.value=''
 if(!file)return
 try{
  if(file.size>4096)throw Error()
  const v=JSON.parse(await file.text())
  if(shelf||scope.value==='live')return
  applyView(v,true)
 }catch{viewMessage.textContent='Check the archive view file. Your filters are unchanged.'}
}
find('view-file-save').onclick=async()=>{
 flushSearch()
 const v=viewData()
 if(!validView(v)){viewMessage.textContent='Choose a page with artwork first.';return}
 try{
  const blob=new Blob([JSON.stringify(v)],{type:'application/json'})
  if(blob.size>4096)throw Error()
  await window.saveToHost('maestro-archive-view.json',blob)
  viewMessage.textContent='View file prepared. Check Downloads.'
 }catch{viewMessage.textContent='View file not saved. Try again.'}
}
