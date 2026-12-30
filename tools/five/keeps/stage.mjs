import {declaration,storage} from "./first-start.mjs"
import {readFileSync,writeFileSync,copyFileSync} from 'node:fs'
import {join} from 'node:path'
export function stageKeeps(backend){
 copyFileSync(join(import.meta.dirname,'kept.mjs'),join(backend,'kept.mjs'))
 const beats=join(import.meta.dirname,'../instruments')
 copyFileSync(join(beats,'library-backend.mjs'),join(backend,'library-backend.mjs'))
 const wheels=join(import.meta.dirname,'../wheels')
 copyFileSync(join(wheels,'member.mjs'),join(backend,'member.mjs'))
 const file=join(backend,'methods.ts')
 const db=join(backend,'database.mjs')
 writeFileSync(db,storage(readFileSync(db,'utf8')))
 const source=declaration(readFileSync(file,'utf8'))
 const marker=' methods:{'
 if(source.split(marker).length!==2)throw Error('Review Spin method declarations')
 const add=`import {kept} from './kept.mjs'
const keptOutput=z.object({status:z.number(),before:z.number().optional(),items:z.array(z.object({
 id:z.string(),slots:z.boolean(),question:z.string(),status:z.string(),count:z.number(),bestOf:z.number(),until:z.string(),result:z.string(),board:z.string().max(2048).optional()
})).optional()})
const personal=(name:string,description:string,effect:'read'|'write',input:z.ZodType)=>defineAppMethod({
 description,effect,input,output:keptOutput,hidden:true,requires:[],
 handler:(data,context:any,caller)=>caller.workflow?{status:403}:kept(context.ctx.storage.sql,caller.actor,name,data)
})
`
 writeFileSync(file,readFileSync(join(beats,'library-methods.txt'),'utf8')+readFileSync(join(wheels,'methods.txt'),'utf8')+add+source.replace(marker,marker+`
  readBeats:drumMethod(false),
  writeBeats:drumMethod(true),
  getRecovery:copyMethod('getRecovery','Read the current member recovery draft.','read',z.strictObject({})),
  saveRecovery:copyMethod('saveRecovery','Update the recovery draft at the expected revision.','write',z.strictObject({revision:copyId.nullable(),record:copyText})),
  clearRecovery:copyMethod('clearRecovery','Clear the current member recovery draft at the expected revision.','write',z.strictObject({revision:copyId})),
  myWheels:copyMethod('myWheels','List your private wheel copies.','read',z.strictObject({})),
  openWheel:copyMethod('openWheel','Read one of your private wheel copies.','read',z.strictObject({id:copyId})),
  storeWheel:copyMethod('storeWheel','Save or update one of your private wheel copies.','write',z.strictObject({id:copyId.optional(),revision:copyId.optional(),record:copyText})),
  removeWheel:copyMethod('removeWheel','Remove one of your private wheel copies.','write',z.strictObject(copyRevision)),
  keptDraws:personal('keptDraws','List draws explicitly kept by the signed-in member.','read',z.strictObject({before:z.number().int().positive().optional()})),
  bookmarkDraw:personal('bookmarkDraw','Keep or forget a link to a saved draw.','write',z.strictObject({id,keep:z.boolean(),board:z.string().max(2048).optional()})),`))
}
