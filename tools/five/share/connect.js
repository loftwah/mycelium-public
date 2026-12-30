if(window!==window.top){
 const script=document.createElement('script')
 script.src='./bridge.js'
 document.head.append(script)
}else{
 window.saveToHost=async(name,blob)=>{
  const a=document.createElement('a')
  a.download=name;a.href=URL.createObjectURL(blob)
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
}
