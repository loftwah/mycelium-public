import { fresh, position, place, routes } from "../../engine.js";
import {defineAppBackend,defineAppMethod} from "@fungi.computer/agar/backend-definition";
import * as z from "zod";
export const appBackend=defineAppBackend({methods:{

replay: defineAppMethod({
  description: "Compare two routes using up to 64 drop times in seconds. Each time starts at the previous landing. Try [0.35,0.65,0.65,0.01].",
  effect: "read", requires: [],
  input: z.strictObject({seconds:z.array(z.number()).max(64)}),
  output: z.object({scores:z.array(z.object({route:z.string(),points:z.number(),height:z.number(),perfect:z.number(),finished:z.boolean()})),error:z.string().optional()}),
  handler: ({seconds}) => {
    if(!seconds.length || seconds.some(t=>t<0 || t>=60))
      return {scores:[],error:"Enter 1 to 64 drop times, each from 0 to under 60 seconds."};
    return {scores:Object.values(routes).map(route=>{
      let state=fresh();
      for(const time of seconds) { if(state.over) break; state=place(state,position(state,time,route.pace),route.rescue); }
      const {height,points,perfect}=state;
      return {route:route.title,height,points,perfect,finished:state.over};
    })};
  }
}),
inspect: defineAppMethod({
description: "Read the upstream revision and local processing boundary for this installation.",
effect:"read", requires:[],input:z.strictObject({}),output:z.object({source:z.string(),uploads:z.boolean()}),
handler:()=>({source:"5ec6fd4ade38bedb0ea70be9aacd06e8b16b060a",uploads:false})})
}});
