import {defineAppBackend,defineAppMethod} from '@fungi.computer/agar/backend-definition'
import * as z from 'zod'
import {rank} from './rank.mjs'
export const appBackend=defineAppBackend({methods:{
 rank:defineAppMethod({
  description:'Check a poster title and nine ordered text labels, then generate a plain-text ranked description. No poster is stored.',
  effect:'read',requires:[],
  input:z.strictObject({title:z.string().max(100),items:z.array(z.string().max(100)).max(20)}),
  output:z.object({error:z.string().optional(),title:z.string(),labels:z.array(z.string()),alt:z.string()}),
  handler:({title,items})=>{
   try{return rank(title,items)}
   catch(e){return {error:e instanceof Error?e.message:'Check your nine labels.',title:'',labels:[],alt:''}}
  }
 })
}})
