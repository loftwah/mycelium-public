function mountFeedback(piece,x,expand){
 if(x.live||x.hiddenFromGallery||x.assetId.startsWith('live-'))return
 const wrapper=node(piece,'div')
 wrapper.innerHTML=/*markup*/''
 const editor=wrapper.querySelector('form')
 editor.dataset.assetId=x.assetId
 editor.dataset.revision=x.revision
 const textarea=editor.querySelector('textarea')
 textarea.id='note-'+x.assetId
 editor.querySelector('label[for]').htmlFor=textarea.id
 let version
 async function feedback(action,input){
 const body={id:x.assetId,revision:x.revision,action:action||'read'}
 if(action)body.version=version
 if(action==='save')Object.assign(body,{vote:input.get('vote'),note:input.get('note'),quality:input.get('quality')?Number(input.get('quality')):null})
 const result=await window.callShare(action?'saveReaction':'readReactions',body)
 if(result.status===409)throw Error('This library changed. Copy your note and reopen the artwork before saving.')
 if(result.status!==200||!Number.isSafeInteger(result.version))throw Error('Feedback is unavailable. Try again.')
 version=result.version
 if(action||voteVersion!==version)await loadVotes()
 return result
 }
 if(expand)wrapper.querySelector('details').open=true
 /*controller*/
 if(expand){
  wrapper.querySelector('summary').focus()
  wrapper.scrollIntoView({block:'center'})
 }
}
