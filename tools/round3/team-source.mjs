// Prepare a private editor transfer. This script has no Team credentials.
import {readFileSync,writeFileSync,mkdirSync,rmSync,mkdtempSync,lstatSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {resolve,dirname} from 'node:path'
import assert from 'node:assert/strict'

const slug=process.argv[3]??'spin-draw'
const apps=['spin-draw','cut','launch-kit','dock-drop','link-check','migration-map',
  'pass-the-phone','sleeve','this-or-that','top-nine','usage-explainer']
assert(apps.includes(slug),'Unknown collection App')
assert([3,4].includes(process.argv.length),'Pass a new output directory and optional App slug')
const root=fileURLToPath(new URL('../../'+slug+'/',import.meta.url))
const binary=['launch-kit','dock-drop'].includes(slug)
const tracked=execFileSync('git',['ls-files','-z','.'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean)
const files=tracked.filter(x=>!['.gitignore','README.md','package.json'].includes(x)&&!x.startsWith('oyster/'))
files.push('package.json')
for (const name of files) {
  assert(/^[a-z0-9_.\/-]+$/i.test(name) && !name.split('/').some(x=>x.startsWith('.')),name)
  assert(lstatSync(root+name).isFile(),name)
  assert(/^(LICENSE|.*\.(json|css|html|mjs|js|ts|tsx|txt|cjs|svg|webmanifest|png|webp|woff2))$/.test(name),name)
}
const out=resolve(process.argv[2])
const tmp=mkdtempSync(dirname(out)+'/.team-')
const pick=(obj,names)=>Object.fromEntries(names.map(key=>[key,obj[key]]))
try {
  const pkg=JSON.parse(readFileSync(root+'package.json'))
  assert.equal(pkg.name,slug)
  const deps=pkg.dependencies
  pkg.dependencies=pick(deps,['@fungi.computer/agar','@fungi.computer/agar-browser','react','react-dom','zod'])
  if(slug==='link-check')pkg.dependencies.htmlparser2=deps.htmlparser2
  pkg.devDependencies=pick(pkg.devDependencies,['vite','@vitejs/plugin-react'])
  delete pkg.scripts
  writeFileSync(tmp+'/package.json',JSON.stringify(pkg,null,2)+'\n')
  const source=readFileSync(root+'package-lock.json')
  const old=JSON.parse(source).packages
  const path=tmp+'/package-lock.json'
  writeFileSync(path,source)
  execFileSync('npm',['install','--package-lock-only','--omit-lockfile-registry-resolved','--ignore-scripts','--no-audit','--no-fund','--offline'],{cwd:tmp,stdio:['ignore','ignore','inherit']})
  const lock=JSON.parse(readFileSync(path))
  for(const [name,row] of Object.entries(lock.packages)){
    if(name){
      assert(row.integrity && old[name]?.integrity===row.integrity && old[name].version===row.version,name)
    }
    for(const k of ['resolved','funding','license','engines']) delete row[k]
  }
  writeFileSync(path,JSON.stringify(lock)+'\n')
  const inventory={}
  const bodies=new Map()
  for(const file of files){
    const bytes=readFileSync((['package.json','package-lock.json'].includes(file)?tmp+'/':root)+file)
    bodies.set(file,bytes)
    if(!binary)assert(Buffer.byteLength(JSON.stringify(bytes.toString()))<65536,file)
    inventory[file]=[bytes.length,createHash('sha256').update(bytes).digest('hex')]
  }
  mkdirSync(out,{mode:0o700})

  for(const file of files){
    mkdirSync(dirname(out+'/'+file),{recursive:true})
    writeFileSync(out+'/'+file,bodies.get(file),{flag:'wx'})
  }
  console.log(JSON.stringify(inventory,null,2))
}finally{rmSync(tmp,{recursive:true,force:true})}
