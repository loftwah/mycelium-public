import {appMethods} from '@fungi.computer/agar/backend'
window.callSpin=async(method,input)=>{
  const host=await connected
  const methods=host.capabilities.require(appMethods)
  const call=(name,data)=>methods.call(name,JSON.stringify(data))
  const first=await call(method,input)
  if(!first.next)return first
  let offset=first.next
  const chunks=[first.record]
  while(offset){
    const ticketed=method==='receipt'||method==='watchSeries'
    const args=ticketed?{ticket:input.ticket}:{id:first.id}
    const part=await call(ticketed?method:'currentSeries',{...args,offset,atRevision:first.revision})
    if(part.status!==200||part.id!==first.id||part.revision!==first.revision||part.next&&part.next<=offset)throw Error('Reopen this series to load the latest score.')
    chunks.push(part.record)
    offset=part.next
  }
  return {...first,record:chunks.join(''),next:undefined}
}
