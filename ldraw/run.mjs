import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
const root=resolve(process.env.LDRAW_ROOT||process.env.HOME+'/gits/app-composer-ldraw')
const {createLdrawMcp,launchScope,SERVER_VERSION}=await import(root+'/scripts/mcp/server.mjs')
const {Client,InMemoryTransport}=await import(createRequire(root+'/package.json').resolve('@modelcontextprotocol/client'))
const dir=await mkdtemp(resolve('ldraw/trial-'))
const server=createLdrawMcp(launchScope(['--workspace',dir]))
const [ct,st]=InMemoryTransport.createLinkedPair()
const client=new Client({name:'mycelium',version:SERVER_VERSION})
await server.connect(st);await client.connect(ct)
async function call(name,input,negative=false){
const r=await client.callTool({name:'ldraw_'+name,arguments:input})
if(negative){assert(r.isError);console.log('refused',r.content[0].text.slice(0,130));return}
if(r.isError)throw Error(r.content[0].text)
return r.structuredContent}
try{
console.log(dir,(await client.listTools()).tools.map(t=>t.name))
const path='source.excalidraw'
let {revision}=await call('create_scene',{path,template:'architecture',project:'general'})
const operations=Object.entries({'preset-title':'Check a bookmark after a move','preset-note':'Test each old address before switching traffic.','preset-flow-1-label':'Bookmark','preset-flow-2-label':'Old URL','preset-flow-3-label':'Response','preset-storage-D1-title':'301','preset-storage-D1-note':'Permanent move','preset-storage-R2-title':'302','preset-storage-R2-note':'Temporary move','preset-storage-KV-title':'404','preset-storage-KV-note':'Page missing','preset-storage-Queues-title':'410','preset-storage-Queues-note':'Page retired','preset-footer':'Check the final page too. A redirect can still send readers to the wrong story.'}).map(([id,text])=>({op:'update_label',id,text}))
const edit={path,expectedRevision:revision,operations}
let result=await call('modify_scene',edit)
await call('modify_scene',edit,true)
assert.equal((await call('read_scene',{path})).revision,result.revision)
await writeFile(dir+'/invalid.excalidraw','{}')
await call('read_scene',{path:'invalid.excalidraw'},true)
await mkdir(dir+'/proof')
console.log(await call('render_scene',{path,expectedRevision:result.revision,outputDir:'proof'}).then(x=>x.provenance))
const reopened='proof/drawing.excalidraw'
console.log((await call('read_scene',{path:reopened})).revision)
for(const file of [path,reopened]){
 const {elements}=JSON.parse(await readFile(dir+'/'+file))
 for(let i=1;i<=2;i++){
 const arrow=elements.find(e=>e.id==='preset-flow-arrow-'+i)
 for(const [edge,j] of [[arrow.startBinding,i],[arrow.endBinding,i+1]]){
 assert.equal(edge.elementId,'preset-flow-'+j)
 assert(elements.find(e=>e.id===edge.elementId).boundElements.some(b=>b.id===arrow.id))
 }}
 console.log(file,'4/4 endpoints verified')
}
}finally{await client.close();await server.close()}
