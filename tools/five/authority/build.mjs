import {execFileSync} from 'node:child_process'
import {resolve,join} from 'node:path'
import {mkdirSync,copyFileSync,cpSync} from 'node:fs'
const here=import.meta.dirname
const [assets,root]=process.argv.slice(2).map(x=>resolve(x))
const run=(script,...args)=>execFileSync(process.execPath,[script,...args],{cwd:resolve(here,script.startsWith('spin-build')?'ui':'.'),stdio:'inherit'})
mkdirSync(root)
const backend=join(root,'backend')
run('prepare.mjs',backend)
for(const [mode,sdk] of [['legacy',resolve(here,'../legacy')],['modern',resolve(here,'../../../spin-draw')]]){
 const client=join(root,mode+'-client')
 mkdirSync(client)
 copyFileSync(join(here,'../input/projects/spin/package.json'),join(client,'package.json'))
 const bundle=join(client,'bundle')
 cpSync(join(assets,'bundle'),bundle,{recursive:true})
 run('spin-build.cjs',bundle)
 run('make-bridge.mjs',sdk,join(bundle,'bridge.js'))
 run('pack.mjs',client,backend,join(root,mode),sdk)
}
