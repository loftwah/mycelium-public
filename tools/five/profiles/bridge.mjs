import {appMethods} from '@fungi.computer/agar/backend'
window.profileMethod=async(method,input)=>{
 const host=await connected
 return host.capabilities.require(appMethods).call(method,JSON.stringify(input))
}

import {appStorage} from '@fungi.computer/agar/storage'
window.readerPreference=async(action,basedOn,value)=>{
 const client=(await connected).capabilities.require(appStorage)
 const key='reader-theme',scope='member'
 if(action==='read')return (await client.read(key)).member
 if(action==='reset')return client.reset({key,scope,basedOn})
 if(action==='write'&&(value==='dark'||value==='light'))return client.write({key,scope,basedOn,value})
 throw Error('Invalid reading theme')
}

// Accept host navigation only. A page message or query string is not a host request.
connected.then(({context})=>{
 const seen=new Set()
 const receive=()=>{
  const q=context.get().openRequest
  if(q?.kind!=='navigate'||!q.requestId||seen.has(q.requestId)||!window.openPublishedProfile)return
  seen.add(q.requestId)
  if(!Array.isArray(q.params)||q.params.length!==1||q.params[0]?.key!=='profile')return
  const id=q.params[0].value
  if(typeof id==='string'&&/^[a-z0-9][a-z0-9._-]{0,39}$/.test(id))window.openPublishedProfile(id)
 }
 const off=context.subscribe(receive)
 window.addEventListener('profile-reader-ready',receive)
 window.addEventListener('pagehide',()=>{
  off()
  window.removeEventListener('profile-reader-ready',receive)
 },{once:true})
 receive()
}).catch(()=>{})

window.copyProfileAddress=async text=>{
 const app=await connected
 const result=await app.ui.requestBrowserAction({kind:'copyText',text})
 if(result.kind!=='copied')throw Error('Copy unavailable')
}
