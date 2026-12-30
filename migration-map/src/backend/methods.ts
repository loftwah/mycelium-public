import { analyse, staticRules, staticVersion, bulk } from "../../migration-map/plan.js";
import {defineAppBackend,defineAppMethod} from "@fungi.computer/agar/backend-definition";
import * as z from "zod";
export const appBackend=defineAppBackend({methods:{

reviewPlan: defineAppMethod({
  description: "Review an exported Migration Map JSON string for conflicts. Returns rules only for ready plans. No deployment or network check.",
  effect: "read", requires: [],
  input: z.strictObject({plan:z.string().max(64000)}),
  output: z.object({ready:z.boolean(),blocked:z.array(z.number()),rules:z.string().optional(),error:z.string().optional()}),
  handler: ({plan}) => {
    try {
      const data=JSON.parse(plan);
      const result=analyse(data);
      const blocked=result.rows.filter(row=>row.errors.length).map(row=>row.id);
      if(!result.ready)return {ready:false,blocked,error:"Resolve the flagged rows in Migration Map before exporting."};
      return {ready:true,blocked,rules:data.version===staticVersion?staticRules(data):bulk(data)};
    } catch {
      return {ready:false,blocked:[],error:"Send a Migration Map plan exported as JSON with up to 64,000 characters."};
    }
  }
}),
inspect: defineAppMethod({
description: "Read the upstream revision and local processing boundary for this installation.",
effect:"read", requires:[],input:z.strictObject({}),output:z.object({source:z.string(),uploads:z.boolean()}),
handler:()=>({source:"fac6ffe3e9bb37da58ea2d5118a278706c3e42b9",uploads:false})})
}});
