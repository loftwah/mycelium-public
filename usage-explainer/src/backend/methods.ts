import {defineAppBackend,defineAppMethod} from '@fungi.computer/agar/backend-definition'
import * as z from 'zod'
import {compare} from './compare.mjs'
const row=z.object({id:z.string(),earlier:z.number().nullable(),later:z.number().nullable()})
export const appBackend=defineAppBackend({methods:{
 compare:defineAppMethod({
  description:'Compare two sanitised UTC days. Each string starts with YYYY-MM-DD, then one alias and request count per line, e.g. gallery 2400. Use ? for gaps and ~2400 for estimates. Both are excluded from totals. No credentials or original reports.',
  effect:'read',requires:[],
  input:z.strictObject({before:z.string().max(8192),after:z.string().max(8192)}),
  output:z.object({error:z.string().optional(),earlier:z.string(),later:z.string(),comparable:z.number(),first:z.number().nullable(),last:z.number().nullable(),delta:z.number().nullable(),changes:z.array(row.extend({delta:z.number()})),unknown:z.array(row.extend({earlierEstimate:z.number().nullable(),laterEstimate:z.number().nullable()}))}),
  handler:({before,after})=>{
   try{return compare(before,after)}
   catch(e){return {error:e instanceof Error?e.message:"Check the summaries.",earlier:"",later:"",comparable:0,first:null,last:null,delta:null,changes:[],unknown:[]}}
  }
 })
}})
