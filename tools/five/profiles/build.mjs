import {execFileSync} from 'node:child_process'
import {resolve,join} from 'node:path'
import {mkdirSync,copyFileSync,cpSync,writeFileSync,readFileSync} from 'node:fs'
import {buildSync} from '../legacy/node_modules/esbuild/lib/main.js'
import assert from 'node:assert/strict'
const here=import.meta.dirname
import {profileDesktop} from './desktop.mjs'
const [assets,root]=process.argv.slice(2,4).map(x=>resolve(x))
assert(process.argv.length===4 || (process.argv.length===6&&process.argv[4]==='--desktop'))
const source=join(assets,'projects/profile')
const run=(script,...args)=>execFileSync(process.execPath,[join(here,'../authority',script),...args],{stdio:'inherit'})
const define={PROFILE_DESKTOP:'null'}
if(process.argv[5]){
 const {fungi}=JSON.parse(readFileSync(join(source,'package.json')))
 define.PROFILE_DESKTOP=JSON.stringify(profileDesktop(process.argv[5],fungi.appId))
}
const studio=buildSync({define,absWorkingDir:here,loader:{'.css':'text','.woff2':'binary'},entryPoints:['studio.js'],bundle:true,format:'iife',platform:'browser',target:'es2022',minify:true,write:false,legalComments:'inline'}).outputFiles[0].contents
mkdirSync(root)
for(const [mode,sdk] of [['legacy',resolve(here,'../legacy')],['modern',resolve(here,'../../../spin-draw')]]){
 const client=join(root,mode+'-client')
 mkdirSync(client)
 const manifest=JSON.parse(readFileSync(join(source,'package.json')))
 assert.equal(manifest.fungi.app.storage,undefined)
 manifest.fungi.app.storage=[{key:'reader-theme',scopes:['member'],maxBytes:64}]
 writeFileSync(join(client,'package.json'),JSON.stringify(manifest,null,2)+'\n')
 const bundle=join(client,'bundle')
 cpSync(join(source,'bundle'),bundle,{recursive:true})
 const html=join(bundle,'index.html'),markup=readFileSync(html,'utf8')
 const anchor='<script type="module" src="./profile.js"></script>'
 assert.equal(markup.split(anchor).length,2)
 writeFileSync(html,markup.replace(anchor,anchor+'<script type="module" src="./studio.js"></script>'))
 writeFileSync(join(bundle,'studio.js'),studio)
 for(const file of ['herethere-art-v4-480.webp','space-latin-20261018.woff2','lucide-license.txt']) copyFileSync(join(here,'here-there',file),join(bundle,'brand',file))
 copyFileSync(join(here,'LICENSE'),join(bundle,'linkarooie-license.txt'))
 copyFileSync(join(here,'../../../launch-kit/brand/OFL-Space-Grotesk.txt'),join(bundle,'OFL-Space-Grotesk.txt'))
 copyFileSync(join(here,'../../../launch-kit/LICENSE'),join(bundle,'launch-kit-license.txt'))
 run('make-bridge.mjs',sdk,join(bundle,'bridge.js'),'profile')
 if(process.argv[5]){
  const target=join(bundle,'bridge.js')
  const bridge=readFileSync(target,'utf8')
  assert(bridge.includes('copyProfileAddress'))
 }
 run('pack.mjs',client,join(here,'backend'),join(root,mode),sdk)
}
