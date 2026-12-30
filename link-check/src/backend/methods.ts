import {defineAppBackend,defineAppMethod} from '@fungi.computer/agar/backend-definition'
import * as z from 'zod'
import {inspect} from './check.mjs'
export const appBackend=defineAppBackend({methods:{
 inspect:defineAppMethod({
  description:'Inspect public head markup for a missing Open Graph image, duplicate title and conflicting preview fields. Never retrieves a URL. Send only public markup, up to 32,000 characters.',
  effect:'read',requires:[],input:z.strictObject({html:z.string().min(1).max(32000)}),
  output:z.object({page:z.string(),social:z.string(),image:z.string(),alternate:z.string(),titleX:z.string(),description:z.string(),problems:z.array(z.string())}),
  handler:({html})=>inspect(html)
 })
}})
