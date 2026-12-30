
import {appStorage} from '@fungi.computer/agar/storage'
window.archiveView=async (action,basedOn,value)=>{
 const client=(await connected).capabilities.require(appStorage)
 const key='archive-view',scope='member'
 if(action==='read')return (await client.read(key)).member
 if(action==='write')return client.write({key,scope,basedOn,value})
 if(action==='reset')return client.reset({key,scope,basedOn})
 throw Error('Unknown archive action')
}
