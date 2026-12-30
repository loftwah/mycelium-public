import {z} from 'zod'
import {defineAppBackend,defineAppMethod} from '@fungi.computer/agar/backend-definition'
import {execute} from './database.mjs'

const result=z.object({status:z.number(),error:z.string().optional(),record:z.string().optional(),slots:z.boolean().optional(),ticket:z.string().optional(),id:z.string().optional(),revision:z.number().optional(),next:z.number().optional()})
const id=z.string().max(36)
const page={offset:z.number().int().nonnegative().optional(),atRevision:z.number().int().nonnegative().optional()}
const target=z.strictObject({id})
const method=(name:string,description:string,effect:'read'|'write',input:z.ZodType)=>defineAppMethod({
  description,effect,input,output:result,requires:[],
  ...(name==='receipt'?{}:{hidden:true as const}),
  handler:(data,context:any,caller)=>caller.workflow&&name!=='receipt'?{status:403,error:'Use Spin directly.'}:execute(context.ctx.storage.sql,caller.actor,name,data)
})
export const appBackend=defineAppBackend({
 methods:{
  startSeries:method('startSeries','Create a series for the current member.','write',z.strictObject({config:z.string().max(65536),slots:z.boolean(),requestId:z.string().length(36).optional()})),
  currentSeries:method('currentSeries','Reopen a series owned by this member.','read',z.strictObject({id,...page})),
  takeTurn:method('takeTurn','Advance an open series at the expected revision.','write',z.strictObject({id,revision:z.number().int().nonnegative(),action:z.enum(['spin','finish','abandon'])})),
  watchSeries:method('watchSeries','Watch a shared draw as a member without taking a turn.','read',z.strictObject({ticket:z.string().length(64),...page})),
  shareReceipt:method('shareReceipt','Create a temporary read code for this draw.','write',target.extend({live:z.literal(true).optional()})),
  revokeReceipt:method('revokeReceipt','Disable the current result code.','write',target),
  receipt:method('receipt','Read a finished Spin result with a temporary code from its owner. Return the existing record without drawing again. When next is present concatenate the record fragments by supplying next as offset and revision as atRevision with the same ticket.','read',z.strictObject({ticket:z.string().length(64),...page}))
 }
})
