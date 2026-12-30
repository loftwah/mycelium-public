import {connectApp} from '@fungi.computer/agar-browser'
let host
if(parent!==window)connectApp({host:'parent'}).then(session=>{
 host=session
 addEventListener('pagehide',()=>session.dispose(),{once:true})
}).catch(()=>console.warn('Host unavailable'))
export async function save(text){
 const name='link-check.txt',mime='text/plain',bytes=new TextEncoder().encode(text)
 if(host){
  const result=await host.ui.requestBrowserAction({kind:'saveFile',bytes,name,mime})
  return result.kind==='saved'
 }
 if(parent!==window)return false
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([bytes],{type:mime}));a.download=name
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 return true
}
