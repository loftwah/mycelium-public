// Only the Oyster bridge owns authentication. Never send the local owner flag.
const optIn=byId('save-member'),memberStatus=byId('member-status'),lookup=byId('lookup-member')
const lookupFields=byId('lookup-fields'),lookupId=byId('member-id'),drawId=byId('draw-id')
const shareDialog=byId('member-sharing'),ticketField=byId('share-ticket'),ticketStatus=byId('ticket-status')
const createTicket=byId('confirm-sharing'),revokeTicket=byId('revoke-result'),shareResult=byId('share-result')
let memberId='', uncertainId='', watching=null
const watchToggle=byId('watch-toggle'),watchCode=byId('watch-code'),watchOpen=byId('watch-open'),watchLeave=byId('watch-leave')
function foldWatch(){
 byId('watch-fields').hidden=true
 watchToggle.setAttribute('aria-expanded','false')
 watchCode.value=''
}
watchToggle.onclick=()=>{
 if(!byId('watch-fields').hidden)return foldWatch()
 foldLookup()
 byId('watch-fields').hidden=false
 watchToggle.setAttribute('aria-expanded','true')
 watchCode.focus()
}
watchCode.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();watchOpen.click()}}
watchLeave.onclick=()=>{
 if(!watching||playing||transferring)return
 watching=null
 if(typeof resetStage==='function')resetStage()
 else location.reload()
}
addEventListener('pagehide',()=>{foldWatch();watching=null})
async function readShared(ticket,previous){
 const reply=await oyster('watchSeries',{ticket})
 const next=await accepted(reply,previous?.id)
 if(previous&&(next.commitment!==previous.commitment||next.revision<previous.revision||reply.slots!==slots))throw Error(invalidDraw)
 return {session:next,slots:reply.slots===true}
}
async function refreshShared(id,body){
 if(body||id!==watching.id)throw Error('Only the owner can play this draw.')
 try{
  return await readShared(watching.ticket,session)
 }catch(error){
  memberStatus.textContent='Last known score. The code may have expired or been revoked.'
  throw Error('Could not refresh the shared draw. No turn was taken.')
 }
}
watchOpen.onclick=()=>transfer(async()=>{
 if(session?.status==='open')return
 const ticket=watchCode.value.trim().toLowerCase()
 if(!spinSecretPattern.test(ticket)){memberStatus.textContent='Enter the full read-only code.';return}
 try{
  const result=await readShared(ticket)
  if(typeof detachBoard==='function')detachBoard()
  slots=result.slots
  optIn.checked=false
  memberId=owner=example=''
  watching={ticket,id:result.session.id}
  foldWatch()
  showError('')
  displayLabels()
  render(result.session)
  get(result.session.status==='open'?'refresh':'playback').scrollIntoView({block:'nearest'})
 }catch{memberStatus.textContent='Could not open the draw. Check the code, connection and expiry.'}
})
const checkScore=byId('check-score')
const uncertain='Your last action may have counted. Check the saved score before continuing.'
checkScore.onclick=()=>get('refresh').click()
const unavailable='Could not reach Oyster. Check your connection and try again.'
const invalidDraw='Oyster returned an invalid draw. Refresh before continuing.'
const conflict='Another screen advanced this draw. The score is up to date. Your turn was not added.'
const localMessage='Local only · Results include all choices.'
optIn.checked=false
function foldLookup(){
 lookupFields.hidden=true
 lookup.setAttribute('aria-expanded','false')
 lookupId.value=''
}
function syncMember(active){
 const busy=playing||transferring
 byId('member-draw').hidden=window===window.top&&typeof window.callSpin!=='function'&&!memberId
 byId('member-choice').hidden=lookup.hidden=active
 optIn.disabled=lookup.disabled=lookupId.disabled=byId('resume-member').disabled=busy||active
 if(active){optIn.checked=false;foldLookup()}
 if(watching&&session?.id!==watching.id)watching=null
 watchToggle.hidden=active
 watchToggle.disabled=watchCode.disabled=watchOpen.disabled=watchLeave.disabled=busy
 if(active)foldWatch()
 watchLeave.hidden=!watching
 checkpoint.hidden=active&&!!(memberId||watching)
 byId('saved-member').hidden=!memberId
 if(uncertainId!==memberId)uncertainId=''
 checkScore.hidden=!uncertainId
 checkScore.disabled=busy
 drawId.value=memberId
 byId('copy-id').disabled=busy
 revokeTicket.hidden=!memberId
 shareResult.hidden=!memberId||!['completed','open'].includes(session?.status)
 shareResult.textContent=active?'Share live draw':'Share result'
 revokeTicket.disabled=shareResult.disabled=busy
}
lookup.onclick=()=>{
 foldWatch()
 if(!lookupFields.hidden)return foldLookup()
 lookupFields.hidden=false;lookup.setAttribute('aria-expanded','true')
 lookupId.focus()
}
// Keep the pending key in this tab only. Never retain a list of earlier choices.
let pendingStart
optIn.onchange=()=>{
 pendingStart=undefined
 memberStatus.textContent=''
 hint.textContent=optIn.checked?'Your next draw will be saved to this Oyster account.':memberId?'Keep the ID for the saved draw. Your next draw stays local.':localMessage
}
async function oyster(method,input){
 let reply
 try{reply=await window.callSpin(method,input);if(typeof reply==='string')reply=JSON.parse(reply)}catch{throw Error(unavailable)}
 if(!reply||!Number.isSafeInteger(reply.status))throw Error(unavailable)
 if(reply.status===403||reply.status===404||reply.status===410)throw Error('Draw unavailable. Check the ID, account and 30-day expiry.')
 if(reply.status!==200&&reply.status!==201&&!(reply.status===409&&method==='takeTurn'))throw Error('Oyster could not complete that action. Check the draw and try again.')
 return reply
}
async function accepted(reply,id){
 try{
  const s=decodeSpinHistory(JSON.parse(reply.record))
  const config=validateSpinConfig(s.config)
  if(!spinIdPattern.test(s.id)||id&&s.id!==id||!config||s.version!=='composer.spin/1'||
    !spinSecretPattern.test(s.commitment)||s.configHash!==await configHash(s.id,config)||
    !Number.isSafeInteger(s.revision)||!Number.isFinite(Date.parse(s.expiresAt)))throw Error()
  if(s.status!=='open')return await window.checkReceipt(s)
  if('seed' in s||s.revision!==s.rounds.length||s.rounds.some((r,i)=>r.index!==i||
    !Number.isInteger(r.winner)||r.winner<0||r.winner>=config.entries.length))throw Error()
  const progress=spinProgress(config,s.rounds)
  if(s.winner!==-1||progress.winner!==-1||progress.tieBreak!==s.tieBreak||
    JSON.stringify(s.totals)!==JSON.stringify(progress.totals))throw Error()
  return s
 }catch{throw Error(invalidDraw)}
}
async function requestMember(id,body){
 const checking=id&&id===uncertainId
 memberStatus.textContent=''
 try{
  // Reconcile uncertain writes once, even if the player presses Run series.
  // Never hand a read back to drawOne as a fresh spin.
  if(checking)automatic=false
  if(!id){
   const config=JSON.stringify(body)
   if(!pendingStart||pendingStart.config!==config||pendingStart.slots!==slots){
    pendingStart={config,slots,requestId:crypto.randomUUID()}
   }
  }
  const reply=checking?await oyster('currentSeries',{id}):!id?await oyster('startSeries',pendingStart):
   body?await oyster('takeTurn',{id,revision:body.revision,action:body.action}):await oyster('currentSeries',{id})
  const stale=reply.status===409
  const next=await accepted(stale&&!reply.record?await oyster('currentSeries',{id}):reply,id)
  if(id&&(next.revision<session.revision||next.commitment!==session.commitment))throw Error(invalidDraw)
  if(!id){
   if(next.configHash!==await configHash(next.id,body)||reply.slots!==slots)throw Error(invalidDraw)
   pendingStart=undefined
   if(next.status!=='open'||next.revision!==0){
    automatic=false
    owner='member'
    memberId=next.id
    optIn.checked=false
    render(next)
    throw Error('Saved draw restored. No extra turn was added.')
   }
   memberId=next.id
   optIn.checked=false
  }
  if(checking){
   const changed=next.revision>session.revision
   uncertainId=''
   const message=changed?'Saved score restored. Check the latest result.':'Score unchanged at last check. No new turn requested.'
   memberStatus.textContent=message
   if(body){
    render(next)
    throw Error(message)
   }
  }
  if(stale){
   automatic=false
   render(next)
   throw Error(conflict)
  }
  return {session:next,owner:'member'}
 }catch(error){
  if(!id&&pendingStart&&error.message===unavailable){
   automatic=false
   memberStatus.textContent='Start unconfirmed. Try again here with the same choices to recover this draw.'
   throw Error(memberStatus.textContent)
  }
  if(id&&((!checking&&body&&error.message!==conflict)||uncertainId===id)){
   automatic=false
   uncertainId=id
   const message=error.message===unavailable?uncertain:error.message+' '+uncertain
   memberStatus.textContent=message
   throw Error(message)
  }
  memberStatus.textContent=error.message
  throw error
 }
}
byId('resume-member').onclick=()=>transfer(async()=>{
 if(session?.status==='open')return
 const id=lookupId.value.trim().toLowerCase()
 if(!spinIdPattern.test(id)){memberStatus.textContent='Enter the full draw ID.';return}
 memberStatus.textContent='Opening draw…'
 try{
  const reply=await oyster('currentSeries',{id})
  const next=await accepted(reply,id)
  slots=reply.slots===true
  memberId=id
  optIn.checked=false
  owner='member';example=''
  foldLookup()
  showError('')
  displayLabels()
  render(next)
  memberStatus.textContent='Opened the saved draw.'
  requestAnimationFrame(()=>get(next.status==='open'?'draw':'spin-again').focus())
 }catch(error){memberStatus.textContent=error.message}
})
lookupId.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();byId('resume-member').click()}}
byId('copy-id').onclick=async()=>{
 try{await navigator.clipboard.writeText(drawId.value);memberStatus.textContent='Draw ID copied.'}
 catch{drawId.select();memberStatus.textContent='Copy the selected draw ID.'}
}
const canIssue=()=>memberId&&session?.id===memberId&&['open','completed'].includes(session.status)
const clearShare=()=>{
 ticketField.value='';ticketField.type='password'
 byId('ticket-box').hidden=true;byId('show-ticket').textContent='Show code'
 createTicket.hidden=false
 ticketStatus.textContent=''
}
shareResult.onclick=()=>{
 if(!canIssue()||playing||transferring)return
 clearShare()
 const live=session.status==='open'
 byId('member-share-heading').textContent=live?'Share the live draw':'Share the result'
 byId('share-disclosure').textContent=(live?'Members with this code can see every choice, refresh the score and read the final result.':'Anyone with this code and read access can see all choices and the result.')+' Access lasts up to 15 minutes. A new code replaces the previous one. In Spin, choose Watch a draw and enter the code. Revoke access stops new reads. Saved copies remain readable.'
 shareDialog.showModal()
}
shareDialog.oncancel=e=>{if(transferring)e.preventDefault()}
shareDialog.onclose=clearShare
byId('close-sharing').onclick=()=>shareDialog.close()
addEventListener('pagehide',()=>{clearShare();shareDialog.close();optIn.checked=false})
createTicket.onclick=()=>transfer(async()=>{
 if(!canIssue()||!shareDialog.open||createTicket.hidden)return
 createTicket.disabled=byId('close-sharing').disabled=true
 try{
  const reply=await oyster('shareReceipt',{id:memberId,...(session.status==='open'?{live:true}:{})})
  if(!shareDialog.open)return
  if(typeof reply.ticket!=='string'||!spinSecretPattern.test(reply.ticket))throw Error('Code unavailable. Revoke access before trying again.')
  ticketField.value=reply.ticket
  byId('ticket-box').hidden=false;createTicket.hidden=true
  ticketStatus.textContent='Code ready. Closing hides it. Use Revoke access to stop new reads.'
  byId('show-ticket').focus()
 }catch(error){ticketStatus.textContent=error.message}
 finally{createTicket.disabled=byId('close-sharing').disabled=false}
})
byId('show-ticket').onclick=()=>{
 ticketField.type=ticketField.type==='password'?'text':'password'
 byId('show-ticket').textContent=ticketField.type==='password'?'Show code':'Hide code'
}
byId('copy-ticket').onclick=async()=>{
 try{await navigator.clipboard.writeText(ticketField.value);ticketStatus.textContent='Code copied. Send it separately.'}
 catch{ticketField.type='text';byId('show-ticket').textContent='Hide code';ticketField.select();ticketStatus.textContent='Copy the selected code manually.'}
}
revokeTicket.onclick=()=>transfer(async()=>{
 if(!memberId||session?.id!==memberId)return
 try{
  await oyster('revokeReceipt',{id:memberId})
  clearShare()
  memberStatus.textContent='Access revoked. Existing copies remain readable.'
 }catch(error){memberStatus.textContent=error.message}
})
