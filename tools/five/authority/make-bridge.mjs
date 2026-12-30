import {readFileSync,writeFileSync,realpathSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
const home=import.meta.dirname
const sdk=realpathSync(process.argv[2])
const file=resolve(process.argv[3])
const read=p=>readFileSync(join(home,p),'utf8')
const {build}=await import(pathToFileURL(join(sdk,'node_modules/esbuild/lib/main.js')))
const old=JSON.parse(readFileSync(join(sdk,'node_modules/@fungi.computer/oyster/package.json'))).version==='0.25.0'
const input=read('../input/bridge.js')+'\n'+read(process.argv[4]==='ldraw'?'../drawings/bridge.mjs':process.argv[4]==='profile'?'../profiles/bridge.mjs':process.argv[4]==='share'?'../live/bridge.mjs':'bridge.mjs')
const route=process.argv[6]==='paired'?'\n'+read('../boards/paired/'+process.argv[4]+'-bridge.mjs'):''
const archive=process.argv[5]==='sheets'?read('../sheets/storage.mjs'):''
const result=await build({stdin:{contents:(old?input.replace('@fungi.computer/agar-browser','@fungi.computer/agar'):input)+archive+route,resolveDir:sdk,sourcefile:'bridge.js'},bundle:true,format:'iife',platform:'browser',minify:true,write:false})
writeFileSync(file,result.outputFiles[0].contents)
