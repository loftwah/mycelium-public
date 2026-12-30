// Website templates target /?preset=… and /?wheel=…. Inside Oyster the root
// belongs to the host. Reuse the live editor and never navigate to that URL.
;(()=>{
 const previous=document.createElement('button')
 previous.id='save-previous'
 previous.type='button'
 previous.hidden=true
 previous.textContent='Save previous result'
 previous.title='Includes the question and all choices. Available until the next draw or reload.'
 saveLocal.after(previous)
 let record
 previous.onclick=()=>transfer(async()=>{
  if(!record)return
  try{
   await download('spin-draw-record.json',JSON.stringify(record))
   hint.textContent='Check Downloads for your previous draw and all choices.'
  }catch{hint.textContent='Could not save. Try again before the next draw.'}
 })
 const sync=syncBookmarks
 syncBookmarks=active=>{
  sync(active)
  if(session)record=undefined
  previous.hidden=!record
  previous.disabled=playing||transferring
 }
 const stop=event=>{event.preventDefault();event.stopImmediatePropagation()}
 function reset(){
  if(playing||transferring||setup.inert)return false
  if(!session)return true
  if(session.status==='open'){
   showError('Finish or abandon this series before changing wheels.')
   return false
  }
  record=session
  detachBoard()
  resetStage()
  hint.textContent='Save the previous result with all choices before drawing again or leaving.'
  return true
 }
 const useConfig=(config,edit=false)=>{
  const checked=validateSpinConfig(config)
  if(!checked||!reset())return
  get('browse-wheels').dispatchEvent(new CustomEvent('wheelmix',{detail:checked}))
  if(edit) get('edit-choices').click()
  else get('spin-now').focus()
 }
 replaceQuestion=config=>useConfig(config)
 // The original editor's listeners run after capture and still own undo,
 // favourites, recent presets, title variants and row validation.
 for(const name of ['wheelpreset','wheelmix'])root.addEventListener(name,event=>{
  if(name==='wheelpreset'&&!Object.hasOwn(spinPresetById,event.detail?.id))return
  if(!reset())stop(event)
 },true)
 root.addEventListener('click',event=>{
  const el=event.target.closest('a,button')
  if(!el)return
  if(el.matches('[data-new-wheel],[data-reset-wheel],[data-clear-wheel],[data-quick-preset],[data-quick-chains]')){
   if(!reset())stop(event)
   return
  }
  if(el.matches('[data-edit-copy],[data-remix],[data-eliminate],[data-fresh-play]')){
   stop(event)
   if(!session)return
   const {config,winner}=session
   const entries=el.hasAttribute('data-eliminate')?config.entries.filter((_,i)=>i!==winner):config.entries
   useConfig({...config,entries},el.matches('[data-edit-copy],[data-remix]'))
   return
  }
  if(!el.matches('a[data-pack-link],[data-local] .area-card a,[data-variants] a'))return
  const id=el.dataset.packLink||new URL(el.href).searchParams.get('preset')
  if(!Object.hasOwn(spinPresetById,id))return
  stop(event)
  get('local').close()
  root.dispatchEvent(new CustomEvent('wheelpreset',{detail:{id}}))
  if(!session)get('spin-now').focus()
 },true)
})()
