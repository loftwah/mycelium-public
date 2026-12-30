import {appMethods} from '@fungi.computer/agar/backend'
window.shareMethod=async(method,input)=>{
 const host=await connected
 return host.capabilities.require(appMethods).call(method,JSON.stringify(input))
}
