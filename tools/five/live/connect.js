if(window!==window.top){
 const script=document.createElement('script')
 script.src='./bridge.js'
 const ready=new Promise(resolve=>{
  script.onload=()=>resolve(typeof window.shareMethod==='function')
  script.onerror=()=>resolve(false)
 })
 window.callShare=async(method,input)=>{
  if(!await ready)throw Error('Reconnect to Share and try again.')
  return window.shareMethod(method,input)
 }
 document.head.append(script)
}else{
 window.saveToHost=async(name,blob)=>{
  const a=document.createElement('a')
  a.download=name;a.href=URL.createObjectURL(blob)
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
}
