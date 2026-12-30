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
 let view=0
 const urls=new Set()
 function cleanup(){view++;for(const u of urls)URL.revokeObjectURL(u);urls.clear();save.onclick=pick.onclick=null;review.replaceChildren()}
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
 const params=new URLSearchParams(new FormData(form))
 params.set('after',after)
 const filters=artworkFilters(params),words=filters.query.toLowerCase().split(/\s+/)
 let rows=shelf?[...selected].map(id=>items.get(id)):data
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
 if(x.thumb){let img=a.querySelector('img');img.src=x.thumb;img.alt=x.alt;img.loading='lazy';img.width=x.thumbnailSize?.width||480;img.height=x.thumbnailSize?.height||252}
 else{thumb.className='catalog-text';thumb.textContent='Catalogue · '+artworkLabel(x.project)}
 const b=document.createElement('button');b.className='save-pick';b.textContent=selected.has(x.assetId)?'Remove':'Shortlist';b.setAttribute('aria-pressed',String(selected.has(x.assetId)));b.onclick=()=>toggle(x)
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
 find('save-list').onclick=async()=>{
  if(busy||!selected.size)return
  const records=[...selected].map(id=>{const {revision,record}=items.get(id);return {id,revision,record}})
  lock(true)
  try{
   const blob=new Blob([JSON.stringify({format,catalogue,records})],{type:'application/json'})
   await window.saveToHost('shortlist.json',blob)
   output.textContent='Check Downloads for the shortlist. It contains public IDs and revision checks only.'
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
   const doc=JSON.parse(await file.text())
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
    const x=items.get(id)
    const reason=retired.includes(id)?'Withdrawn':!x?'Unavailable':legacy?'No revision in older file':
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
  }catch{output.textContent='Could not open that shortlist. Your selection is unchanged.'}
  finally{lock(false)}
 }
 form.onsubmit=e=>{e.preventDefault();reset()}
 form.oninput=()=>{clearTimeout(timer);timer=setTimeout(reset,90)}
 scope.onchange=reset
 scope.value='thumb'
 nav.querySelector('.edition').textContent=(stage==='production'?'Local catalogue · 30 Dec 2026':'Fictional test overlay · '+stage)+' · '+catalogue.slice(0,12)+' · Check current permissions before sharing.'
 for(const x of document.querySelectorAll('.gallery-pagination,[data-gallery-more],.gallery-pager'))x.remove()
 render()
}
start().catch(()=>{grid.replaceChildren();readout.textContent='Catalogue check failed. Reopen a trusted copy.';form.inert=true})
