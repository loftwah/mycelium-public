import {buildSync} from '../legacy/node_modules/esbuild/lib/main.js'
const here=import.meta.dirname
export function bundle(data,digest){
 const rows=data.map(({assetId,title,credit,alt,revision,record,hiddenFromGallery})=>({assetId,title,credit,alt,revision,record,hiddenFromGallery}))
 return buildSync({stdin:{contents:'import {createBoardTools} from "./contract.mjs";Object.assign(window,createBoardTools('+JSON.stringify(rows)+','+JSON.stringify(digest)+'))',resolveDir:here},bundle:true,platform:'browser',format:'iife',minify:true,write:false}).outputFiles[0].contents
}
