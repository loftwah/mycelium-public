import assert from 'node:assert/strict'
import {themes,rank} from './src/backend/rank.mjs'
for(const {title,items} of Object.values(themes)){
 const {labels,alt}=rank(title,items)
 assert.deepEqual(labels,items)
 items.forEach((item,i)=>assert.ok(alt.includes('#'+(i+1)+' '+item)))
}

// No microtask, timer or canvas callback may precede the host request.
import {sendPoster, posterBytes} from './src/export.mjs'
const events=[]
const picture={toDataURL(mime){
 assert.equal(mime,'image/png')
 events.push('encode')
 return 'data:image/png;base64,iVBORw0KGgoA/w=='
}}
const pending=sendPoster({ui:{requestBrowserAction(request){
 events.push('send')
 assert.deepEqual(request,{kind:'saveFile',name:'top-nine.png',mime:'image/png',
  bytes:Uint8Array.of(137,80,78,71,13,10,26,10,0,255)})
 return Promise.resolve({kind:'refused',reason:'no-user-gesture'})
}}},picture)
assert.deepEqual(events,['encode','send'])
assert.equal((await pending).reason,'no-user-gesture')
assert.throws(()=>posterBytes({toDataURL:()=> 'data:,'}))

import {manualPicture} from './src/export.mjs'
const preview={removeAttribute(name){delete this[name]}}
for(const invalid of [()=> 'data:,',()=>{throw new Error('No canvas')}]) {
 assert.equal(manualPicture(picture,preview,'Nine'),true)
 assert.equal(preview.hidden,false)
 assert.equal(manualPicture({toDataURL:invalid},preview,'Nine'),false)
 assert.equal(preview.hidden,true)
 assert.equal(preview.src,undefined)
}
