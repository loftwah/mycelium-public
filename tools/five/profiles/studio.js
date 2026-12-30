import {guestbook} from './guest.js'
import {cardPanel} from './cards.js'
import {blank,validate} from './backend/validate.mjs'
import './editor.js'
import './reader-src/reader.mjs'
import css from './studio.css'

const element=(tag,attrs={},text='')=>{
 const el=document.createElement(tag)
 for(const [key,value] of Object.entries(attrs)) el.setAttribute(key,value)
 el.textContent=text
 return el
}
document.head.append(element('style',{},css))
const strip=element('div',{id:'lk-station'})
strip.innerHTML=`
 <div class="lk-model"><b>Linkarooie</b><span>PRIVATE OYSTER</span></div>
 <button id="lk-studio" type="button">My collection</button>
 <form id="lk-find"><input required maxlength="41" placeholder="@handle" aria-label="Oyster profile handle" autocapitalize="none" autocomplete="off" spellcheck="false"><button type="submit">Open profile</button></form>
 <output role="status" id="lk-note"></output>`
document.querySelector('#main').before(strip)
const example=document.querySelector('#profile-draft')
if(example)document.querySelector('.creator-hero').append(example)
const find=strip.querySelector('form'),handle=find.querySelector('input'),status=strip.querySelector('output')
const launcher=strip.querySelector('#lk-studio')
const original=document.querySelector('#profile-draft summary')
if(original)original.textContent='Edit a private profile copy'
const version=v=>Number.isSafeInteger(v)&&v>=0
async function api(method,params={},progress=()=>{}){
 const payload={...params}
 if(method==='saveProfile'){
  payload.document=JSON.stringify(validate(payload.profile))
  delete payload.profile
 }
 const call=window.profileMethod
 const stride=12000
 let reply
 if(method==='saveProfile'&&payload.document.length>stride){
  const {document:raw,version}=payload,transfer=crypto.randomUUID(),total=Math.ceil(raw.length/stride)
  // Part zero reserves the member transfer. Await it before any other write.
  const stage=async index=>{
   const chunk=raw.slice(index*stride,(index+1)*stride)
   return call('stageProfile',{version,index,total,chunk,transfer})
  }
  for(let start=0;start<total;){
   const size=Math.min(start===0?1:3,total-start)
   const results=await Promise.all(Array.from({length:size},(_,i)=>stage(start+i)))
   const error=results.find(part=>part.status!==200)
   if(error)return error
   start+=size
   progress('Saving pictures and text · '+start+' / '+total)
  }
  reply=await call('commitProfile',{version,transfer})
 }else reply=await call(method,payload)
 if(!reply||!Number.isInteger(reply.status))throw Error('Oyster did not confirm the result. Reopen your collection to check it.')
 if(reply.status!==200)return reply
 let {document:raw,total,token,...rest}=reply
 if(!version(rest.version))throw Error('Unknown profile revision. Reopen this app.')
 if(total!==undefined){
  if(!Number.isInteger(total)||total<2||total>48||!/^([a-f0-9]{64})$/.test(token)||raw.length!==stride)throw Error('Incomplete profile. Reopen it.')
  const handle=method==='readProfile'?params.handle:''
  const fetchPart=async index=>{
   const part=await call('profilePart',{handle,version:rest.version,index,token})
   if(part.status!==200||part.version!==rest.version||part.index!==index||part.total!==total||part.token!==token||
      typeof part.document!=='string'||part.document.length>stride||(index<total-1&&part.document.length!==stride))
     throw Error('Profile changed during transfer. Open it again.')
   return part.document
  }
  for(let start=1;start<total;start+=3){
   const size=Math.min(3,total-start)
   const chunks=await Promise.all(Array.from({length:size},(_,i)=>fetchPart(start+i)))
   raw+=chunks.join('')
   progress('Reading profile · '+(start+size)+' / '+total)
  }
 }
 const profile=raw===null?null:validate(JSON.parse(raw))
 if(method==='readProfile'){
  if(!profile||!profile.config.handle||profile.config.handle.toLowerCase()!==params.handle.toLowerCase()||
    ['cards','tags','achievements'].some(k=>profile[k].some(item=>item.status!=='published')))throw Error('Profile unavailable.')
 }else if(!version(rest.shownVersion)||typeof rest.shownHandle!=='string')throw Error('Profile state unavailable.')
 if(method==='showProfile'&&rest.shownHandle)handle.value=rest.shownHandle
 return {...rest,profile}
}
function modal(title,mode){
 const panel=element('dialog',{class:'lk-window','aria-label':title})
 const bar=element('div',{class:'lk-bar'})
 const name=element('strong',{},title)
 const close=element('button',{type:'button'},'Close')
 const root=element('div',{class:'lk-'+mode})
 const body=element('div',{class:'lk-space'})
 bar.append(name,close)
 body.append(root)
 panel.append(bar,body)
 document.body.append(panel)
 let cleanup,closing=false
 const dismiss=()=>{
  if(closing)return
  if(root.dataset.dirty==='true'){
   const ask=element('dialog',{class:'lk-ask','aria-label':'Unsaved changes'})
   const back=element('button',{type:'button'},'Keep editing')
   const discard=element('button',{type:'button'},'Discard local edits')
   ask.append(element('p',{},mode==='reader'?'Discard your unsaved postcard note?':'Close without saving these changes? Your last saved version will stay in Oyster.'),back,discard)
   panel.append(ask)
   back.onclick=()=>ask.close()
   discard.onclick=()=>{ask.close();panel.close()}
   ask.onclose=()=>ask.remove()
   ask.showModal()
   return
  }
  panel.close()
 }
 close.onclick=dismiss
 panel.addEventListener('cancel',event=>{if(event.target===panel){event.preventDefault();dismiss()}})
 panel.addEventListener('keydown',event=>{if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k')event.stopPropagation()})
 panel.onclose=()=>{closing=true;try{if(typeof cleanup==='function')cleanup()}finally{panel.remove()}}
 panel.showModal()
 return {panel,root,bar,name,close,render(fn,data){
  if(!panel.open)return
  if(typeof cleanup==='function')cleanup()
  cleanup=null;root.replaceChildren();body.scrollTop=0
  cleanup=fn(root,data)
 }}
}
const showOnly=data=>{
 const p=validate(data)
 return {...p,...Object.fromEntries(['cards','tags','achievements'].map(k=>[k,p[k].filter(x=>x.status==='published')]))}
}
function preview(data){
 const draft=showOnly(data)
 const ui=modal('Preview · visible items only','reader')
 ui.render(window.mountReader,draft)
}
window.linkarooie=Object.freeze({api,validate,blank,preview,cardPanel,save:(name,blob)=>window.saveToHost(name,blob)})
let waiting=false
async function launch(task){
 if(waiting)return
 waiting=true
 status.textContent='Opening…'
 try{await task();status.textContent=''}
 catch(e){status.textContent=e.message?.length<=175?e.message:'Could not connect. Reopen this app and try again.'}
 finally{waiting=false;openPendingProfile()}
}
launcher.onclick=()=>launch(async()=>{
 const state=await api('loadProfile',{},text=>status.textContent=text)
 if(state.status!==200)throw Error(state.error||'Open as an Oyster member to edit your own collection.')
 if(state.shownHandle)handle.value=state.shownHandle
 const ui=modal('My collection','editor')
 ui.render(window.mountEditor,state)
})
find.onsubmit=e=>{
 e.preventDefault()
 const id=handle.value.trim().replace(/^@/,'').toLowerCase()
 if(!/^[a-z0-9][a-z0-9._-]{0,39}$/.test(id)){status.textContent='Enter a handle using letters, numbers, dots, underscores or hyphens.';return}
 const ui=modal('@'+id,'reader')
 const reload=element('button',{id:'lk-refresh',type:'button'},'Refresh')
 ui.bar.insertBefore(reload,ui.close)
 const note=message=>ui.render((root,s)=>{root.append(element('p',{class:'lk-info',role:'status'},s))},message)
 reload.onclick=async()=>{
  if(reload.disabled)return
  if(ui.root.dataset.dirty==='true')return
  ui.root.parentElement.querySelector('[data-book]')?.remove()
  reload.disabled=true;ui.name.textContent='@'+id
  note('Checking this profile…')
  try{
   const item=await api('readProfile',{handle:id},text=>{if(ui.panel.open)note(text)})
   if(!ui.panel.open)return
   if(item.status!==200){note(item.status===404?'No profile is currently shared under this handle in Oyster.':'Profile unavailable. Try refreshing.');return}
   ui.name.textContent='@'+id+' · v'+item.version
   const openBook=mode=>guestbook(modal('@'+id+' · Postcards','reader'),id,item.version,mode)
   ui.render((root,profile)=>window.mountReader(root,profile,openBook,dirty=>{
     root.dataset.dirty=String(dirty)
     reload.disabled=dirty
     reload.title=dirty?'Download or clear the note before refreshing.':''
   },{publishedSnapshot:true}),item.profile)
   const book=element('button',{type:'button'},'Here / there · Postcards')
   book.onclick=()=>openBook('featured')
   ui.root.before(book)
   book.dataset.book='true'
  }catch{note('Could not check this profile. Try refreshing.')}
  finally{reload.disabled=false}
 }
 reload.click()
}

// Wait for any open editor or postcard to close without discarding its contents.
let pendingProfile
function openPendingProfile(){
 if(!pendingProfile||waiting||document.querySelector('dialog[open]'))return
 handle.value=pendingProfile
 pendingProfile=undefined
 status.textContent=''
 find.requestSubmit()
}
document.addEventListener('close',openPendingProfile,true)
window.openPublishedProfile=id=>{
 pendingProfile=id
 openPendingProfile()
}
window.dispatchEvent(new Event('profile-reader-ready'))
