import { validateSettings, DEFAULTS, contrast } from "../../modules/contract.js";
import {defineAppBackend,defineAppMethod} from "@fungi.computer/agar/backend-definition";
import * as z from "zod";
export const appBackend=defineAppBackend({methods:{

prepareKit: defineAppMethod({
  description: "Create editable Launch Kit settings from the artwork file's SHA-256 digest, a title, subtitle and artwork description. Supply optional six-digit hex ink and background. Import the returned JSON alongside your artwork.",
  effect: "read", requires: [],
  input: z.strictObject({sha256:z.string(),title:z.string(),subtitle:z.string(),alt:z.string(),ink:z.string().optional(),background:z.string().optional()}),
  output: z.object({settings:z.string().optional(),contrast:z.number().optional(),error:z.string().optional()}),
  handler: (input) => {
    try {
      if(!input.title.trim()||!input.alt.trim())return {error:"Give the kit a title and describe your artwork."};
      const {sha256,...fields}=input;
      if (!/^[a-f0-9]{64}$/.test(sha256))return {error:"Provide the original image SHA-256 in lowercase hexadecimal."};
      const settings=validateSettings({...DEFAULTS,...fields});
      const ratio=contrast(settings.ink,settings.background);
      if(ratio<4.5)return {contrast:ratio,error:"Increase the contrast between ink and background to at least 4.5."};
      return {settings:JSON.stringify({format:"app-composer.launch-kit",version:1,source:{sha256},settings},null,2),contrast:ratio};
    } catch(e){return {error:e instanceof Error?e.message:"Check the title and colours."};}
  }
}),
inspect: defineAppMethod({
description: "Read the upstream revision and local processing boundary for this installation.",
effect:"read", requires:[],input:z.strictObject({}),output:z.object({source:z.string(),uploads:z.boolean()}),
handler:()=>({source:"7a7b619303602b13ef2058cb54ba8918551b2869",uploads:false})})
}});
