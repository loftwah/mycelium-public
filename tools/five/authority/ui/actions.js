const byId=id=>document.getElementById(id)
const saveLocal=byId('local-save'), openLocal=byId('local-open'), hint=byId('local-hint')
const modal=byId('handoff'), checkpoint=byId('checkpoint'), apply=byId('confirm-transfer')
const pick=byId('pick-result'), code=byId('checkpoint-code'), keyField=byId('checkpoint-key'), file=byId('checkpoint-file')
const note=byId('checkpoint-note'), reveal=byId('reveal'), copy=byId('copy')
let transferring=false
function syncTransfer(){
 const active=session?.status==='open'
 syncMember(active)
 checkpoint.textContent=active?'Save series':'Resume series'
 checkpoint.disabled=playing||transferring
 pick.disabled=playing||transferring||active
 saveLocal.disabled=playing||transferring||!session||active
}
function localUpdate(next){
 if(watching&&next.id===watching.id&&!owner){
  if(next.status!=='open')watching.ticket=''
  memberStatus.textContent=next.status==='open'?'Watching a shared draw. Refresh to see the latest score.':'Shared draw ended. Replay uses the recorded rounds.'
  hint.textContent='Read only · The owner controls this draw.'
  syncTransfer()
  return
 }
 watching=null
 if(next.id!==memberId||owner!=='member'){memberId='';memberStatus.textContent=''}
 hint.textContent=memberId?'Saved to this Oyster account. Keep the ID to reopen this draw.':next.status==='open'?'Save before leaving. Each file captures one point in the series.':'Local only · Results include all choices.'
 syncTransfer()
}
syncTransfer()
async function transfer(action){
 if(playing||transferring)return
 transferring=true
 syncTransfer()
 for(const button of modal.querySelectorAll('button,input'))button.disabled=true
 try{await action()}finally{
  for(const button of modal.querySelectorAll('button,input'))button.disabled=false
  transferring=false
  syncTransfer()
 }
}
const download=async(name,text)=>{
 const blob=new Blob([text],{type:'application/json'})
 if(window!==window.top)return window.saveToHost(name,blob)
 const a=document.createElement('a')
 a.download=name
 a.href=URL.createObjectURL(blob)
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
saveLocal.onclick=()=>transfer(async()=>{
 if(!session||session.status==='open')return
 try{
  const text=JSON.stringify(session)
  if(new Blob([text]).size>2000000){hint.textContent='This result exceeds the 2 MB file limit.';return}
  await download('spin-draw-record.json',text)
  hint.textContent='Check Downloads for your result and all choices.'
 }catch{hint.textContent='Could not save. Keep this window open and try again.'}
})
pick.onclick=()=>openLocal.click()
openLocal.onchange=()=>transfer(async()=>{
 try{
  if(session?.status==='open')return
  const input=openLocal.files[0]
  if(!input||input.size>2000000)throw Error()
  const record=await window.checkReceipt(JSON.parse(await input.text()))
  optIn.checked=false;foldLookup();owner='';example='';render(record)
  hint.textContent='Reopened a finished draw.'
 }catch{hint.textContent='Choose a verified result up to 2 MB. For a .spin file, use Resume series.'}
 finally{openLocal.value=''}
})
checkpoint.onclick=()=>{
 if(playing||transferring||memberId&&session?.status==='open')return
 const active=session?.status==='open'
 byId('handoff-title').textContent=apply.textContent=checkpoint.textContent
 byId('incoming').hidden=active
 byId('outgoing').hidden=true
 apply.hidden=false
 byId('checkpoint-summary').textContent=active?
  spinModeLabel(session.config.bestOf)+' · '+session.rounds.length+' recorded. Resume before '+new Date(session.expiresAt).toLocaleString()+'.':
  'Choose a .spin file and enter its code. Resuming replaces the current view. Save any result you need first.'
 note.textContent=''
 modal.showModal()
}
const clearTransfer=()=>{
 keyField.value=code.value=file.value=''
 keyField.type='password'
 reveal.textContent='Show code'
}
modal.oncancel=e=>{if(transferring)e.preventDefault()}
modal.onclose=clearTransfer
addEventListener('pagehide',()=>{clearTransfer();modal.close()})
byId('dismiss').onclick=()=>modal.close()
reveal.onclick=()=>{
 keyField.type=keyField.type==='password'?'text':'password'
 reveal.textContent=keyField.type==='password'?'Show code':'Hide code'
}
copy.onclick=async()=>{
 try{await navigator.clipboard.writeText(keyField.value);note.textContent='Code copied. Store it separately from the file.'}
 catch{keyField.type='text';reveal.textContent='Hide code';keyField.select();note.textContent='Copy the selected code manually.'}
}
apply.onclick=()=>transfer(async()=>{
 note.textContent=''
 if(session?.status==='open'){
  try{
   const frozen=await window.freezeSpin(session.id,session.revision,owner,slots)
   await download('spin-round-'+session.revision+'.spin',frozen.file)
   keyField.value=frozen.code
   byId('outgoing').hidden=false
   apply.hidden=true
   requestAnimationFrame(()=>reveal.focus())
   note.textContent='Check Downloads for the .spin file. Save the matching code now.'
  }catch(e){note.textContent=e instanceof RangeError?'This series exceeds the 2 MB limit.':'Could not save. Keep this window open and check the expiry.'}
  return
 }
 try{
  const selected=file.files[0]
  if(!selected||selected.size>2700000||!code.value.trim()){note.textContent='Choose your .spin file up to 2.7 MB and enter the code.';return}
  const saved=await window.thawSpin(await selected.text(),code.value)
  slots=saved.slots
  displayLabels()
  owner=saved.owner;example=''
  render(saved.session)
  modal.close()
  hint.textContent='Resumed after '+session.rounds.length+(session.rounds.length===1?' spin.':' spins.')+' Save again after the next spin.'
  requestAnimationFrame(()=>get('draw').focus())
 }catch(e){note.textContent=e instanceof RangeError?'This series has expired.':'Could not resume. Check the file and code, or open a fresh tab for an earlier copy.'}
})
