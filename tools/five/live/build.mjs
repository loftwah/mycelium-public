import {execFileSync} from 'node:child_process'
import {resolve,join} from 'node:path'
import {mkdirSync,copyFileSync,cpSync,writeFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const here=import.meta.dirname
const [assets,root]=process.argv.slice(2).map(x=>resolve(x))
process.env.ORIGINALS=assets
const {compile}=await import('../share/build.cjs')
const {js}=await compile('production',join(here,'wall.js'))
const source=join(assets,'projects/share')
const run=(script,...args)=>execFileSync(process.execPath,[join(here,'../authority',script),...args],{stdio:'inherit'})
mkdirSync(root)
for(const [mode,sdk] of [['legacy',resolve(here,'../legacy')],['modern',resolve(here,'../../../spin-draw')]]){
 const client=join(root,mode+'-client')
 mkdirSync(client)
 copyFileSync(join(source,'package.json'),join(client,'package.json'))
 const bundle=join(client,'bundle')
 cpSync(join(source,'bundle'),bundle,{recursive:true})
 assert(readFileSync(join(bundle,'index.html'),'utf8').includes('src="./connect.js"'))
 writeFileSync(join(bundle,'gallery.js'),js)
 copyFileSync(join(here,'connect.js'),join(bundle,'connect.js'))
 run('make-bridge.mjs',sdk,join(bundle,'bridge.js'),'share')
 run('pack.mjs',client,join(here,'backend'),join(root,mode),sdk)
}
