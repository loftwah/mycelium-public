const grid=document.querySelector('[data-artwork-grid]'),form=document.querySelector('.gallery-controls'),q=form.elements.art,readout=document.querySelector('.gallery-results p')
const example=grid.querySelector('article').cloneNode(true)
grid.replaceChildren()
readout.textContent='Checking the catalogue…'
const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
async function start(){
 if(await sha(new TextEncoder().encode(snapshot))!==catalogue)throw Error()
 const {data,retired,stage}=JSON.parse(snapshot)
 const items=new Map(data.map(x=>[x.assetId,x]))
 if(items.size!==data.length||retired.some(id=>items.has(id)))throw Error()
 const nav=document.createElement('section')
 nav.className='local-browser'
 nav.innerHTML=`<div class="station"><select id="scope" aria-label="Search in"><option value="all">All ${data.length.toLocaleString('en-US')} records</option><option value="thumb">With local images</option><option value="full">With originals</option><option value="letters">Image lettering</option><option value="files">File details only</option></select>
 <button id="back">Previous</button><button id="next">Next</button><button id="shelf">Shortlist (0)</button><button id="compare" disabled>Compare (0/2)</button>
 <button id="save-list" disabled>Save shortlist</button><button id="open-list">Open shortlist</button><input hidden type="file" accept=".json" aria-label="Shortlist file"></div>
 <p class="edition"></p><output aria-live="polite"></output><details hidden id="exceptions"><summary></summary><ul></ul></details>`
 grid.before(nav)
 const css=document.createElement('style')
 css.textContent=`
 .local-browser{margin:12px 0 18px}.station,.pick-row,.proof footer{display:flex;gap:7px;flex-wrap:wrap;align-items:center}
 .station{background:#1c1e23;padding:10px;border-radius:12px}
 .local-browser button,.local-browser select,.pick-row button,.proof button{font:650 14px system-ui;min-height:44px;padding:8px 12px;border:1px solid #0002;border-radius:7px;background:#edf0f4;box-shadow:inset 0 -2px #0002;color:#15181d;cursor:pointer}
 #scope{appearance:auto!important;color:#15181d!important;-webkit-text-fill-color:#15181d!important;background:#edf0f4!important;height:44px!important;width:auto!important;max-width:100%!important;font:650 14px system-ui!important;padding:6px 10px!important;color-scheme:light}
 .proof footer{margin:4px 0 0;padding:0;border:0}.proof footer button{font-size:13px;padding:6px 8px}
 .station #save-list,.proof #download-image{background:#ff925f}.local-browser button:disabled,.proof button:disabled{opacity:.6;cursor:default}
 .station [aria-pressed=true],.pick-row [aria-pressed=true],#compare:enabled{background:#c5ff47;color:#101419}
 .pick-row{padding:8px}.pick-row button{font-size:13px;padding:6px 8px}
 .proof{width:min(94vw,740px);max-height:90dvh;padding:18px;background:#191b20;color:white;border:1px solid #888;border-radius:14px;margin:auto;overflow:auto;box-sizing:border-box}
 .proof::backdrop{background:#0d0f16b3}.proof h2{font:700 22px/1.2 system-ui;margin:14px 0;color:white}
 .proof p{margin:8px auto;line-height:1.5}.proof img{max-height:41vh;object-fit:contain;width:100%}
 .proof [hidden],.local-browser [hidden]{display:none!important}.catalog-text{padding:22px;font:600 19px system-ui;display:block}
 .local-browser output,.local-browser .edition,.proof output{display:block;line-height:1.5;font-size:14px;margin:8px 0;overflow-wrap:anywhere}
 .proof dl{font:14px/1.5 system-ui;display:grid;grid-template-columns:minmax(90px,23%) minmax(0,1fr);gap:6px 10px;margin:12px 0}
 .proof dt{color:#c8cdd6}.proof dd{margin:0;overflow-wrap:anywhere}.proof details{margin:12px 0}
 .proof summary,.local-browser summary{cursor:pointer;padding:9px 0;font-weight:bold}
 .proof #compare-pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:14px}
 .proof header{position:sticky;top:0;background:#191b20;padding:5px 0}
 .proof section{min-width:0}.proof section img{height:150px}.proof section dl{display:block}.proof section dd{margin-bottom:6px}
 #exceptions li{margin:6px 0;overflow-wrap:anywhere}#exceptions li button{margin-left:8px}
 .station :focus-visible,.proof :focus-visible{outline:3px solid #a3caff;outline-offset:2px}`
 document.head.append(css)
 const find=id=>document.getElementById(id)
 const output=nav.querySelector('output'), input=nav.querySelector('input'),scope=find('scope'),exceptions=find('exceptions')
 const selected=new Set(),pair=new Set()
 let shelf=false,after='',stack=[],timer,busy=false
 const dlg=document.createElement('dialog')
 dlg.className='proof'
 dlg.setAttribute('aria-label','Artwork review')
 dlg.innerHTML='<header><button>Close</button></header><div id="review"></div><footer><button id="download-image">Save image</button><button id="add-pick">Shortlist</button></footer><output></output>'
 document.body.append(dlg)
 const review=find('review'),save=find('download-image'),pick=find('add-pick'),message=dlg.querySelector('output')
 dlg.querySelector('button').onclick=()=>dlg.close()
 let live,liveRows=[]
 let view=0
 const urls=new Set()
 function cleanup(){live?.closeReview();pick.disabled=false;view++;for(const u of urls)URL.revokeObjectURL(u);urls.clear();save.onclick=pick.onclick=null;review.replaceChildren()}
 dlg.addEventListener('close',cleanup)
 function node(parent,type,text){
  const el=document.createElement(type)
  if(text!==undefined)el.textContent=text
  parent.append(el)
  return el
 }
 function details(parent,fields){
  const dl=node(parent,'dl')
  for(const [label,value] of fields)if(value){node(dl,'dt',label);node(dl,'dd',value)}
 }
 function toggle(x){
  if(busy)return
  if(selected.has(x.assetId))selected.delete(x.assetId)
  else selected.add(x.assetId)
  if(shelf)reset();else render()
 }
 function show(parent,x,multiple=false){
  if(x.live)return live.preview(parent,x,multiple)
  const ticket=view
  node(parent,'h2',x.title)
  const source=x.full||x.thumb
  const img=node(parent,'img')
  img.alt=x.alt;img.hidden=true
  const status=node(parent,'p',source?'Checking local image…':'Catalogue details only')
  details(parent,[['Credit',x.credit],['Version',x.original?.version],['Reviewed',x.reviewedAt],['Alt text',x.alt],['Source credit',x.sourceCredit]])
  const more=node(parent,'details')
  more.open=multiple
  node(more,'summary','Revision and source')
  details(more,[['Artwork ID',x.assetId],['Revision',x.revision],['Record',x.record],['File SHA-256',x.original?.sha256],['Preview SHA-256',x.thumbHash],['File',x.original?.url],['Source',x.sourceUrl],['Campaign',x.projectUrl||x.shareUrl]])
  if(!source)return
  const verified=async()=>{
   const response=await fetch(source,{cache:'no-store',redirect:'error'})
   if(!response.ok)throw Error()
   const blob=await response.blob()
   if(await sha(await blob.arrayBuffer())!==(x.full?x.original.sha256:x.thumbHash))throw Error()
   return blob
  }
  verified().then(blob=>{
   if(view!==ticket||!dlg.open)return
   const u=URL.createObjectURL(blob);urls.add(u);img.src=u;img.hidden=false
   status.textContent=x.full?'Original · SHA-256 matches the source file':'Preview · SHA-256 matches this snapshot'
   if(multiple)return
   save.disabled=false
   save.onclick=async()=>{
    save.disabled=true
    try{
     const checked=await verified()
     if(view!==ticket||!dlg.open)return
     await window.saveToHost(x.assetId+'.'+source.split('.').pop(),checked)
     if(view===ticket)message.textContent='Check Downloads for the verified file.'
    }catch{if(view===ticket)message.textContent='Could not verify or save this file.'}
    finally{if(view===ticket)save.disabled=false}
   }
  }).catch(()=>{if(view===ticket)status.textContent='File check failed. Preview and download are unavailable.'})
 }
 function open(x){
  cleanup()
  message.textContent=''
  save.hidden=!x.thumb;save.disabled=true;save.textContent=x.full?'Save image':'Save preview'
  pick.hidden=false
  pick.textContent=selected.has(x.assetId)?'Remove from shortlist':'Shortlist'
  pick.onclick=()=>{toggle(x);dlg.close()}
  show(review,x)
  dlg.showModal();dlg.scrollTop=0
 }
 find('compare').onclick=()=>{
  if(pair.size!==2)return
  cleanup();message.textContent=''
  save.hidden=pick.hidden=true
  const cols=node(review,'div');cols.id='compare-pair'
  for(const id of pair)show(node(cols,'section'),items.get(id),true)
  dlg.showModal();dlg.scrollTop=0
 }
function render(){
 live?.update()
 const params=new URLSearchParams(new FormData(form))
 params.set('after',after)
 const filters=artworkFilters(params),words=filters.query.toLowerCase().split(/\s+/)
 let rows=shelf?[...selected].map(id=>items.get(id)).filter(Boolean):scope.value==='live'?liveRows:data
 if(scope.value==='files'){rows=rows.filter(x=>{
  const text=[x.assetId,x.original?.url,x.original?.version,x.original?.sha256,x.thumbnailUrl,x.revision].join(' ').toLowerCase()
  return words.every(w=>text.includes(w))
 });filters.query=''}
 if(scope.value==='letters'){rows=rows.filter(x=>x.lettering&&words.every(w=>x.lettering.toLowerCase().includes(w)));filters.query=''}
 if(['thumb','full'].includes(scope.value))rows=rows.filter(x=>x[scope.value])
 const page=galleryPage(rows,[],filters)
 grid.replaceChildren()
 for(const x of page.items){
 const tile=example.cloneNode(true),a=tile.querySelector('[data-artwork-open]'),thumb=tile.querySelector('.gallery-thumbnail')
 tile.removeAttribute('data-lead');tile.id='artwork-'+x.assetId;tile.dataset.artworkId=x.assetId
 tile.replaceChildren(a)
 a.setAttribute('aria-label','View '+x.title);a.href='#'+tile.id
 a.onclick=e=>{e.preventDefault();open(x)}
 a.querySelector('h2').textContent=x.title
 a.querySelector('p').textContent=artworkLabel(x.project)+' · '+x.category
 if(x.live){
  thumb.className='live-card';thumb.replaceChildren()
  node(thumb,'span','LIVE / '+x.mime.split('/')[1].toUpperCase())
  node(thumb,'strong',x.credit)
  node(thumb,'small',x.width+' × '+x.height+' · '+Math.ceil(x.size/1024)+' KiB')
  a.querySelector('p').textContent='Open verified original'
 }else if(x.thumb){let img=a.querySelector('img');img.src=x.thumb;img.alt=x.alt;img.loading='lazy';img.width=x.thumbnailSize?.width||480;img.height=x.thumbnailSize?.height||252}
 else{thumb.className='catalog-text';thumb.textContent='Catalogue · '+artworkLabel(x.project)}
 const b=document.createElement('button');b.className='save-pick';b.textContent=selected.has(x.assetId)?'Remove':'Shortlist';b.setAttribute('aria-pressed',String(selected.has(x.assetId)));b.onclick=async()=>{
  if(x.live&&!selected.has(x.assetId)){
   lock(true)
   try{await live.checked(x)}
   catch{output.textContent='This item could not be checked. Refresh the library.';return}
   finally{lock(false)}
  }
  toggle(x)
 }
 const row=node(tile,'div');row.className='pick-row';row.append(b)
 const compare=node(row,'button',pair.has(x.assetId)?'Unpin':'Pin')
 compare.setAttribute('aria-label',(pair.has(x.assetId)?'Unpin ':'Pin ')+x.title+' for comparison')
 compare.setAttribute('aria-pressed',String(pair.has(x.assetId)))
 compare.onclick=()=>{
  if(pair.has(x.assetId))pair.delete(x.assetId)
  else{if(pair.size===2)pair.delete(pair.values().next().value);pair.add(x.assetId)}
  render()
 }
 grid.append(tile)
 }
 readout.textContent=page.total?(page.start+1)+'–'+(page.start+page.items.length)+' of '+page.total:'No matches. Try another search.'
 find('shelf').textContent='Shortlist ('+selected.size+')';find('shelf').setAttribute('aria-pressed',String(shelf))
 find('save-list').disabled=busy||!selected.size
 find('compare').disabled=pair.size!==2
 find('compare').textContent='Compare ('+pair.size+'/2)'
 find('next').disabled=!page.nextAfter;find('back').disabled=!stack.length
 if(live)find('next').hidden=find('back').hidden=!page.nextAfter&&!stack.length
 find('next').onclick=()=>{stack.push(after);after=page.nextAfter;render()}
 find('back').onclick=()=>{after=stack.pop()||'';render()}
}
function reset(){after='';stack=[];render()}
function clear(){form.reset();q.value='';scope.value='all';reset()}
find('shelf').onclick=()=>{shelf=!shelf;clear()}
 const format='mycelium-local-list-v2'
 const fields=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(' ')===keys
 const digest=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)
 const lock=state=>{
  busy=state
  grid.inert=nav.inert=state
  find('save-list').disabled=busy||!selected.size
 }
 const selectedRecords=()=>[...selected].map(id=>{const {revision,record}=items.get(id);return {id,revision,record}})
 find('save-list').onclick=async()=>{
  if(busy||!selected.size)return
  lock(true)
  try{
   if(live&&[...selected].some(live.isLive)){
    const n=selected.size
    await live.refresh();render()
    if(n!==selected.size){output.textContent='Review the remaining picks before saving.';return}
   }
   const records=selectedRecords()
   const blob=new Blob([JSON.stringify({format,catalogue,records})],{type:'application/json'})
   await window.saveToHost('shortlist.json',blob)
   output.textContent='Check Downloads for the shortlist. It contains IDs and revision checks only.'
  }catch{output.textContent='Could not save. Keep this window open and try again.'}
  finally{lock(false)}
 }
 find('open-list').onclick=()=>input.click()
 input.onchange=async()=>{
  if(!input.files.length||busy)return
  const file=input.files[0]
  input.value=''
  lock(true)
  try{
   if(file.size>1500000)throw Error()
   await importList(JSON.parse(await file.text()))
  }catch{output.textContent='Could not open that shortlist. Your selection is unchanged.'}
  finally{lock(false)}
 }
 async function importList(doc){
   const legacy=doc?.format==='mycelium-local-list-v1'
   if(legacy?(!fields(doc,'format ids')||!Array.isArray(doc.ids)):
     (!fields(doc,'catalogue format records')||doc.format!==format||!digest(doc.catalogue)||!Array.isArray(doc.records)))throw Error()
   const records=legacy?doc.ids.map(id=>({id})):doc.records
   if(!records.length||records.length>5000)throw Error()
   const seen=new Set(),matches=[],warnings=[]
   for(const entry of records){
    if(!fields(entry,legacy?'id':'id record revision')||typeof entry.id!=='string'||
       !/^[a-zA-Z0-9_.-]{1,150}$/.test(entry.id)||seen.has(entry.id)||(!legacy&&(!digest(entry.revision)||!digest(entry.record))))throw Error()
    const id=entry.id
    seen.add(id)
   }
   if(live&&records.some(r=>live.isLive(r.id)))await live.refresh()
   for(const entry of records){
    const id=entry.id
    const x=items.get(id)
    const reason=retired.includes(id)||live?.withdrawn.has(id)?'Withdrawn':!x?'Unavailable':legacy?'No revision in older file':
     x.revision!==entry.revision?'Revision changed':x.record!==entry.record?'Record details changed':''
    if(reason)warnings.push({id,x,reason})
    else matches.push(id)
   }
   const list=exceptions.querySelector('ul')
   list.replaceChildren()
   for(const {id,x,reason} of warnings){
    const li=node(list,'li',id+' · '+reason)
    if(x)node(li,'button','Review current').onclick=()=>open(x)
   }
   exceptions.querySelector('summary').textContent=warnings.length+' left out of this import'
   exceptions.open=!!warnings.length;exceptions.hidden=!warnings.length
   for(const id of matches)selected.add(id)
   output.textContent=(legacy?'Older shortlist. Review each item before adding it. ':doc.catalogue===catalogue?'Same catalogue. ':'Different catalogue. ')+matches.length+' matched. Existing picks kept.'
   shelf=true;clear()
 }
 form.onsubmit=e=>{e.preventDefault();reset()}
 form.oninput=()=>{clearTimeout(timer);timer=setTimeout(reset,90)}
 scope.onchange=reset
 scope.value='thumb'
 nav.querySelector('.edition').textContent=(stage==='production'?'Local catalogue · 30 Dec 2026':'Fictional test overlay · '+stage)+' · '+catalogue.slice(0,12)+' · Check current permissions before sharing.'
 for(const x of document.querySelectorAll('.gallery-pagination,[data-gallery-more],.gallery-pager'))x.remove()
 render()
 function connectWhenReady(attempt=0){
  if(typeof window.callShare==='function'){
   live=mountLibrary()
   live.ready()
  }else if(window!==window.top&&attempt<100)setTimeout(()=>connectWhenReady(attempt+1),100)
 }
 connectWhenReady()
 // The archive is immutable. Live metadata is replaced on refresh. Media is never
 // written to a portable list or retained in a thumbnail or browser storage.
 function mountLibrary(){
  let owner=false,version=0
  const panel=node(nav,'section')
  panel.id='library'
  panel.setAttribute('aria-label','Oyster library')
  panel.innerHTML=`<div class="lib-actions">
   <button id="see-library">Live library</button><button id="see-archive">Archive</button><button id="refresh-library">Refresh library</button>
   <button hidden id="add-artwork">Add artwork</button><button id="save-shelf">Save to Oyster</button><button id="load-shelf">Open Oyster list</button>
  </div><p>Withdrawal leaves archive files and downloads intact.</p>
  <output id="library-status" role="status"></output>`
  nav.prepend(panel)
  node(document.head,'style',`
  #library{margin:10px 0 8px;padding:12px;background:#242930;border-radius:12px;color:#fafbff}
  #library p,#library span{display:block;color:#e4e8ef;line-height:1.5;font-size:14px;margin:9px 0 0}
  #library #library-status{color:#bcff97}#library span:empty{display:none}
  #library .lib-actions,#submission .lib-actions,#withdrawal .lib-actions{display:flex;align-items:center;flex-wrap:wrap;gap:7px}
  #library #add-artwork,#submission .accent,#show-withdraw{background:#ff9660;color:#161a1f}
  #library [aria-pressed=true]{background:#bafa65;color:#151920}
  #library button:focus-visible,#submission :focus-visible{outline:3px solid #88ccff;outline-offset:2px}
  #submission{width:min(94vw,610px);color-scheme:dark}
  #submission label{display:block;margin:10px 0;color:#edf0f4;font:650 15px/1.45 system-ui}
  #submission input:not([type=checkbox]),#submission textarea{box-sizing:border-box;width:100%;font:400 16px/1.4 system-ui;background:#101215;color:white;border:1px solid #80858e;border-radius:6px;padding:9px;min-height:44px;display:block}
  #submission input[type=checkbox]{accent-color:#c5ff47;width:21px;height:21px;vertical-align:middle}
  #submission input[type=file]{font-size:14px}
  #submission textarea{min-height:68px}
  #submission #submission-status,#withdrawal{color:#ffbe93}
  #submission #draft-preview img{height:auto;max-height:31vh}
  #submission p,#submission output,#withdrawal p{font:500 15px/1.45 system-ui}
  #submission button:disabled{opacity:.55}
  [data-artwork-grid] .live-card{background:#22272f;color:#f5f8fd;display:grid;gap:14px;padding:18px;border-radius:9px;min-height:118px;align-content:space-between}
  .live-card strong{font:700 18px/1.3 system-ui;overflow-wrap:anywhere}
  .live-card span{font:600 12px/1.3 ui-monospace,monospace;color:#bafa65}
  .live-card small{font-size:13px;color:#e4e8ef}
  @media(max-width:500px){#library .lib-actions{display:grid;grid-template-columns:1fr 1fr}#library button{padding:6px;font-size:13px}}
  `)
  const libScope=node(scope,'option','Live library')
  libScope.value='live'
  const note=find('library-status'),upload=find('add-artwork')
  const tell=text=>{note.textContent=text}
  const withdrawn=new Set()
  const request=async(method,input={})=>{
   let result
   try{
    result=await window.callShare(method,input)
    if(typeof result==='string')result=JSON.parse(result)
   }catch{throw Error('Oyster did not respond. Refresh and try again.')}
   if(result?.status===200)return result
   const msg=result?.status===403?'This account does not have permission.':
    result?.status===409&&method==='saveShelf'?'The list or an image changed. Open the Oyster list before saving again.':
    [404,409,410].includes(result?.status)?'This image is unavailable or has changed. Refresh the library.':
    'Oyster could not complete this action. Check your changes and try again.'
   throw Object.assign(Error(msg),{status:result?.status})
  }
  const isLive=id=>typeof id==='string'&&/^live-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)
  const chunk=30000,maxBytes=4*1024*1024
  const types={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}
  function checkImage(x){
   const {size,width,height,mime,parts}=x
   if(!Object.hasOwn(types,mime)||![size,width,height].every(n=>Number.isSafeInteger(n)&&n>0)||
      size>maxBytes||width>8192||height>8192||width*height>32000000||parts!==Math.ceil(size/chunk))
    throw Error('Choose a JPEG, PNG or WebP up to 4 MiB, 8,192 pixels per edge and 32 megapixels.')
  }
  async function item(x){
   checkImage(x)
   if(!isLive(x.id)||![x.sha256,x.revision,x.record].every(digest)||
      ![x.title,x.credit,x.alt,x.rights,x.reviewedAt].every(v=>typeof v==='string'&&v.trim()))throw Error('Invalid library entry.')
   const hash=value=>sha(new TextEncoder().encode(JSON.stringify(value)))
   const revision=await hash(['artwork',x.id,JSON.stringify([x.sha256,1,null,null,x.reviewedAt])])
   const record=await hash(['share-live/1',x.id,revision,x.title,x.credit,x.alt,x.rights,x.sha256,x.mime,x.size,x.width,x.height,x.parts,x.reviewedAt])
   if(revision!==x.revision||record!==x.record)throw Error('Library revision mismatch. Refresh before continuing.')
   return {live:true,assetId:x.id,project:'oyster',category:'illustration',title:x.title,credit:x.credit,alt:x.alt,rights:x.rights,
    sha256:x.sha256,mime:x.mime,size:x.size,width:x.width,height:x.height,parts:x.parts,reviewedAt:x.reviewedAt,
    revision:x.revision,record:x.record,original:{width:x.width,height:x.height,sha256:x.sha256},tags:[],subjectTags:[],formats:[],versions:[],description:x.alt}
  }
  function remove(id){
   items.delete(id)
   selected.delete(id)
   pair.delete(id)
   liveRows=liveRows.filter(x=>x.assetId!==id)
  }
  function same(x,y){return !!y&&x.assetId===y.assetId&&x.record===y.record&&x.revision===y.revision&&x.sha256===y.sha256}
  async function refresh(){
   const {owner:role,items:entries,withdrawn:retiredIds}=await request('library')
   if(!Array.isArray(entries)||!Array.isArray(retiredIds)||!retiredIds.every(isLive))throw Error('Invalid library response.')
   const fresh=await Promise.all(entries.map(item)),byId=new Map(fresh.map(x=>[x.assetId,x]))
   if(byId.size!==fresh.length||retiredIds.some(id=>byId.has(id)))throw Error('Inconsistent library response.')
   for(const x of liveRows)if(!same(x,byId.get(x.assetId)))remove(x.assetId)
   liveRows=fresh
   for(const x of liveRows)items.set(x.assetId,x)
   withdrawn.clear()
   for(const id of retiredIds)withdrawn.add(id)
   owner=role===true
   upload.hidden=!owner
   find('see-library').textContent='Live library ('+liveRows.length+')'
   tell('')
  }
  async function run(action){
   if(busy)return
   lock(true)
   try{await action()}
   catch(err){tell(err.message)}
   finally{lock(false);render()}
  }
  function switchScope(value){
   form.reset();q.value='';scope.value=value;shelf=false;reset()
  }
  function update(){
   find('see-library').setAttribute('aria-pressed',String(scope.value==='live'&&!shelf))
   find('see-archive').setAttribute('aria-pressed',String(scope.value!=='live'&&!shelf))
   const active=scope.value==='live'&&!shelf
   nav.querySelector('.edition').hidden=active
   find('save-shelf').disabled=!selected.size||selected.size>200
   find('save-shelf').textContent=selected.size>200?'200 picks maximum':'Save to Oyster'
   find('save-shelf').hidden=!selected.size
   find('save-list').hidden=!selected.size
   find('compare').hidden=!pair.size
  }
  async function checked(x){
   const response=await request('lookupArtwork',{id:x.assetId})
   const current=await item(response.item)
   if(!same(x,current)||!same(x,items.get(x.assetId)))throw Error('The record changed. Refresh to review it.')
   return current
  }
  const base64=buf=>btoa(String.fromCharCode(...buf))
  async function bytes(x,ticket,status){
   const entry=await checked(x)
   const buffer=new Uint8Array(entry.size)
   for(let i=0;i<entry.parts;i++){
    if(view!==ticket||!dlg.open)throw Error()
    if(entry.parts>1)status.textContent='Checking file · '+(i+1)+' / '+entry.parts
    const result=await request('readPart',{id:x.assetId,revision:x.revision,index:i})
    if(typeof result.bytes!=='string'||result.bytes.length>40000)throw Error()
    const part=Uint8Array.from(atob(result.bytes),c=>c.charCodeAt(0))
    if(part.length!==Math.min(chunk,entry.size-i*chunk))throw Error()
    buffer.set(part,i*chunk)
   }
   if(await sha(buffer)!==entry.sha256)throw Error('File integrity check failed.')
   await checked(x)
   return new Blob([buffer],{type:entry.mime})
  }
  const withdraw=node(dlg,'div');withdraw.id='withdrawal'
  let withdrawing=false
  dlg.addEventListener('cancel',e=>{if(withdrawing)e.preventDefault()})
  withdraw.hidden=true
  withdraw.innerHTML='<button id="show-withdraw">Withdraw artwork</button><div hidden id="withdraw-review"><p>Remove this artwork from the live library for everyone? New reads will stop. Existing copies and archive files stay available.</p><div class="lib-actions"><button id="cancel-withdraw">Keep artwork</button><button id="confirm-withdraw">Confirm withdrawal</button></div></div>'
  const showWithdraw=find('show-withdraw'),confirmWithdraw=find('confirm-withdraw'),withdrawReview=find('withdraw-review')
  function closeReview(){
   withdraw.hidden=true;withdrawReview.hidden=true;showWithdraw.hidden=false
   confirmWithdraw.onclick=null
  }
  function preview(parent,x,multiple){
   const ticket=view
   const current=()=>view===ticket&&dlg.open
   const title=node(parent,'h2','Checking artwork…'),img=node(parent,'img'),status=node(parent,'p')
   const meta=node(parent,'div')
   img.hidden=true
   if(!multiple){save.hidden=false;save.disabled=pick.disabled=true}
   const block=(text='Image unavailable. Refresh the library.',error)=>{
    if(!current())return
    img.removeAttribute('src');img.hidden=true
    title.textContent='Unable to verify artwork'
    meta.replaceChildren()
    status.textContent=text
    if(!multiple){save.disabled=pick.disabled=true;closeReview()}
    if([404,410].includes(error?.status)&&same(x,items.get(x.assetId)))remove(x.assetId)
    render()
   }
   const read=async()=>{
    const blob=await bytes(x,ticket,status)
    if(!current())return
    const url=URL.createObjectURL(blob);urls.add(url)
    img.src=url;img.alt=x.alt;await img.decode()
    if(!current())return
    img.hidden=false
    title.textContent=x.title;status.textContent='Live original · SHA-256 verified'
    details(meta,[['Credit',x.credit],['Alt text',x.alt],['Rights',x.rights],['Reviewed',x.reviewedAt],['Dimensions',x.width+' × '+x.height],['Revision',x.revision],['File SHA-256',x.sha256]])
    if(multiple)return
    save.disabled=pick.disabled=false
    save.textContent='Save image'
    save.onclick=async()=>{
     save.disabled=pick.disabled=true;showWithdraw.disabled=true
     let verified
     try{verified=await bytes(x,ticket,status)}
     catch(error){block('This file is no longer available or could not be verified.',error);return}
     if(!current())return
     status.textContent='Live original · SHA-256 verified'
     try{await window.saveToHost(x.assetId+'.'+types[x.mime],verified);if(current())message.textContent='Check Downloads for your image.'}
     catch{if(current())message.textContent='Could not save the image. Try again.'}
     finally{if(current()){save.disabled=pick.disabled=showWithdraw.disabled=false}}
    }
    pick.onclick=async()=>{
     pick.disabled=true
     try{await checked(x);if(current()){toggle(x);dlg.close()}}
     catch{block()}
    }
    if(!owner)return
    withdraw.hidden=false;showWithdraw.disabled=false
    showWithdraw.onclick=()=>{
     showWithdraw.hidden=true;withdrawReview.hidden=false
     save.disabled=pick.disabled=true
     find('cancel-withdraw').focus()
    }
    find('cancel-withdraw').onclick=()=>{
     showWithdraw.hidden=false;withdrawReview.hidden=true
     save.disabled=pick.disabled=false;showWithdraw.focus()
    }
    confirmWithdraw.disabled=find('cancel-withdraw').disabled=false
    confirmWithdraw.onclick=async()=>{
     withdrawing=dlg.querySelector('button').disabled=confirmWithdraw.disabled=find('cancel-withdraw').disabled=true
     try{
      await request('withdrawArtwork',{id:x.assetId,revision:x.revision})
      withdrawn.add(x.assetId);remove(x.assetId)
      if(current())dlg.close()
      find('see-library').textContent='Live library ('+liveRows.length+')'
      tell('Artwork withdrawn. Existing copies remain available.');reset()
     }catch(err){block(err.message,err)}finally{withdrawing=dlg.querySelector('button').disabled=false}
    }
   }
   read().catch(error=>block(undefined,error))
  }
  const formDialog=node(document.body,'dialog')
  formDialog.id='submission';formDialog.className='proof'
  formDialog.setAttribute('aria-labelledby','upload-heading')
  formDialog.innerHTML=`<h2 id="upload-heading">Add artwork</h2>
   <form id="upload-form">
   <p>JPEG, PNG or WebP up to 4 MiB. Everyone in this installation can download the original, including any embedded metadata.</p>
   <label>Original image<input required id="image-file" type="file" accept="image/jpeg,image/png,image/webp"></label>
   <label>Title<input required id="image-title" maxlength="120"></label>
   <label>Credit<input required id="image-credit" maxlength="200"></label>
   <label>Alt text<textarea required id="image-alt" maxlength="500"></textarea></label>
   <label>Rights and permitted use<textarea required id="image-rights" maxlength="300"></textarea></label>
   <button id="review-upload" class="accent">Review artwork</button>
   </form>
   <div id="review-upload-pane" hidden>
    <div id="draft-preview"></div>
    <label><input type="checkbox" id="confirm-rights"> I have permission to share this original file and its metadata with everyone in this Oyster installation.</label>
    <div class="lib-actions"><button id="edit-upload">Edit details</button><button id="confirm-upload" class="accent" disabled>Add to live library</button></div>
   </div>
   <output id="submission-status" role="status"></output><button id="cancel-upload">Cancel</button>`
  const draft=find('upload-form'),confirm=find('confirm-upload'),ack=find('confirm-rights')
  const progress=find('submission-status'),reviewPane=find('review-upload-pane'),draftPreview=find('draft-preview')
  let sourceURL='',pending=false,prepared
  const clearDraft=()=>{
   if(sourceURL)URL.revokeObjectURL(sourceURL)
   sourceURL='';prepared=null
   draftPreview.replaceChildren()
   reviewPane.hidden=true;draft.hidden=false
   progress.textContent=''
   ack.checked=false;confirm.disabled=true
  }
  const uploading=state=>{
   pending=state
   find('cancel-upload').disabled=draft.inert=reviewPane.inert=state
  }
  upload.onclick=()=>{
   if(!owner||pending)return
   clearDraft();draft.reset()
   formDialog.showModal()
  }
  formDialog.oncancel=e=>{if(pending)e.preventDefault()}
  formDialog.onclose=()=>{clearDraft();draft.reset()}
  find('cancel-upload').onclick=()=>formDialog.close()
  find('edit-upload').onclick=()=>{clearDraft();find('image-title').focus()}
  ack.onchange=()=>{confirm.disabled=!ack.checked}
  draft.onsubmit=async e=>{
   e.preventDefault()
   if(!owner||pending||!draft.reportValidity())return
   uploading(true)
   try{
    const file=find('image-file').files[0]
    if(!file||!Object.hasOwn(types,file.type)||!file.size||file.size>maxBytes)throw Error('Choose a JPEG, PNG or WebP file up to 4 MiB.')
    const meta={}
    for(const name of ['title','credit','alt','rights']){
     const field=find('image-'+name)
     meta[name]=field.value.trim()
     if(!meta[name]||meta[name].length>field.maxLength)throw Error('Fill every field before you review the artwork.')
    }
    const buffer=new Uint8Array(await file.arrayBuffer())
    const mime=buffer[0]===255&&buffer[1]===216?'image/jpeg':
      buffer[0]===137&&buffer[1]===80&&buffer[2]===78&&buffer[3]===71?'image/png':
      String.fromCharCode(...buffer.slice(0,4))==='RIFF'&&String.fromCharCode(...buffer.slice(8,12))==='WEBP'?'image/webp':''
    if(mime!==file.type)throw Error('The file contents do not match the image type.')
    sourceURL=URL.createObjectURL(new Blob([buffer],{type:mime}))
    const image=node(draftPreview,'img');image.alt=meta.alt;image.src=sourceURL
    try{await image.decode()}catch{throw Error('The browser could not read this image.')}
    Object.assign(meta,{mime,size:buffer.length,width:image.naturalWidth,height:image.naturalHeight,parts:Math.ceil(buffer.length/chunk),sha256:await sha(buffer)})
    checkImage(meta)
    details(draftPreview,[['Title',meta.title],['Credit',meta.credit],['Alt text',meta.alt],['Rights',meta.rights],['File',meta.width+' × '+meta.height+' · '+buffer.length.toLocaleString()+' bytes'],['SHA-256',meta.sha256]])
    prepared={buffer,meta}
    draft.hidden=true;reviewPane.hidden=false
    progress.textContent='Review the original and its credit. Nothing has been uploaded yet.'
    formDialog.scrollTop=0
   }catch(error){clearDraft();progress.textContent=error.message}
   finally{uploading(false)}
  }
  confirm.onclick=async()=>{
   if(!prepared||!ack.checked||pending||!owner||reviewPane.hidden)return
   const {buffer,meta}=prepared
   uploading(true)
   let id
   try{
    id=(await request('beginArtwork',meta)).id
    if(!isLive(id))throw Error('Oyster returned an invalid artwork ID.')
    for(let index=0;index<meta.parts;index++){
     progress.textContent='Uploading · '+(index+1)+' / '+meta.parts
     await request('putPart',{id,index,bytes:base64(buffer.subarray(index*chunk,(index+1)*chunk))})
    }
    await request('approveArtwork',{id})
    formDialog.close()
   }catch(error){
    let message=error.message
    if(isLive(id)){
     try{await request('discardArtwork',{id})}
     catch{message+=' Check the library before retrying.'}
    }
    progress.textContent=message
    ack.checked=false;confirm.disabled=true
    return
   }finally{uploading(false)}
   await run(async()=>{
    await refresh();switchScope('live')
    tell('Artwork added. Open the card to check the saved original.')
   })
  }
  find('see-library').onclick=()=>run(async()=>{await refresh();switchScope('live')})
  find('refresh-library').onclick=()=>run(async()=>{await refresh();reset();tell('Library refreshed.')})
  find('see-archive').onclick=()=>switchScope('thumb')
  find('save-shelf').onclick=()=>run(async()=>{
   if(!selected.size||selected.size>200)return
   const count=selected.size
   if([...selected].some(isLive))await refresh()
   if(count!==selected.size)throw Error('Your selection changed. Review the remaining picks before saving.')
   const records=selectedRecords()
   const saved=await request('saveShelf',{records,version})
   version=saved.version
   tell('Saved '+records.length+' picks to this Oyster account. List version '+version+'.')
  })
  find('load-shelf').onclick=()=>run(async()=>{
   const saved=await request('loadShelf')
   if(!Array.isArray(saved.records)||!Number.isSafeInteger(saved.version))throw Error('Invalid shortlist.')
   if(!saved.records.length){version=saved.version;tell('No saved picks for this account.');return}
   await importList({format,catalogue,records:saved.records})
   version=saved.version
   tell('Opened list version '+version+'. Existing picks kept.')
  })
  async function ready(){
   await run(async()=>{
    await refresh()
    if(liveRows.length&&scope.value==='thumb'&&!shelf&&!q.value)switchScope('live')
   })
  }
  return {ready,refresh,update,preview,closeReview,withdrawn,isLive,checked}
 }
}
start().catch(()=>{grid.replaceChildren();readout.textContent='Catalogue check failed. Reopen a trusted copy.';form.inert=true})
