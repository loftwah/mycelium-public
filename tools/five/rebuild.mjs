// Repackage one extracted, precompiled client. All writes stay in a fresh output tree.
import {readFileSync,writeFileSync,mkdirSync,realpathSync,readdirSync,lstatSync,renameSync} from 'node:fs'
import {resolve,join,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {execFileSync as run} from 'node:child_process'
import assert from 'node:assert/strict'
process.umask(0o077)
const args=process.argv.slice(2)
assert(args.length>=4,'node rebuild.mjs <app> <source-project> <new-output-dir> <legacy-cli-project> [modern-cli-project]')
const [app,input,output,legacy,modern]=args
const read=(p)=>JSON.parse(readFileSync(p))
const sha=(b)=>createHash('sha256').update(b).digest('hex')
const url=(p)=>pathToFileURL(p).href
const root=resolve(output)
const src=realpathSync(input)
const cli=realpathSync(join(legacy,'node_modules'))
const known=read(join(import.meta.dirname,'input/input.json')).apps.find(x=>x.app===app)
assert(known,'App not in recovery set')
assert(lstatSync(join(src,'bundle')).isDirectory(),'Bundle must be a directory')
assert(lstatSync(join(src,'package.json')).isFile(),'Manifest must be a regular file')
const pkg=read(join(src,'package.json'))
assert.equal(pkg.fungi.appId,known.appId)
assert.equal(pkg.name,'maestro-'+app)
assert.equal(pkg.private,true)
assert.equal(pkg.fungi.build.kind,'bundled-html')
assert.equal(pkg.fungi.build.backend,null)
assert.deepEqual(pkg,read(join(import.meta.dirname,'input/projects',app,'package.json')),'Package identity, permissions or recipe changed')
assert.equal(read(join(cli,'@fungi.computer/oyster/package.json')).version,'0.25.0')
assert.equal(read(join(cli,'@fungi.computer/agar/package.json')).version,'0.12.0')
assert.equal(read(join(cli,'esbuild/package.json')).version,'0.28.2')
assert(!root.startsWith(src+sep))
mkdirSync(root)
const home=join(root,'.work')
mkdirSync(home)
const env={HOME:home,TMPDIR:home,PATH:process.env.PATH,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_AUTHOR_DATE:'2026-12-29T00:00:00Z',GIT_COMMITTER_DATE:'2026-12-29T00:00:00Z'}
for(const k of Object.keys(process.env))delete process.env[k]
Object.assign(process.env,env)
const {packRelease}=await import(url(join(cli,'@fungi.computer/oyster/dist/pack.js')))
const {parseRelease,verifyRelease}=await import(url(join(cli,'@fungi.computer/oyster/dist/release.js')))
const {build}=await import(url(join(cli,'esbuild/lib/main.js')))
const bridgePath=join(import.meta.dirname,'input/bridge.js')
const bridge=readFileSync(bridgePath,'utf8')
assert.equal(sha(bridge),read(join(import.meta.dirname,'input/input.json')).files['bridge.js'])
const originalBridge=readFileSync(join(src,'bundle/bridge.js'))
assert.equal(sha(originalBridge),'94bd73c512e9e66f5dc5a614d6b45de8fcd484694e3da6837396f74c503b8b2d')
const adapted=bridge.replace('@fungi.computer/agar-browser','@fungi.computer/agar')
assert.notEqual(bridge,adapted)
const generated=await build({stdin:{contents:adapted,resolveDir:resolve(cli,'..'),sourcefile:'bridge.js'},bundle:true,format:'iife',platform:'browser',minify:true,write:false})
writeFileSync(join(root,'bridge-025.js'),adapted)
const paths=['package.json']
function scan(dir) {
 for(const f of readdirSync(join(src,dir),{withFileTypes:true})){
   assert(!f.name.startsWith('.'),'Unexpected hidden file')
   const p=join(dir,f.name)
   if(f.isDirectory())scan(p)
   else {assert(f.isFile(),p);paths.push(p)}
 }
}
scan('bundle')
paths.sort()
assert(paths.includes('bundle/index.html'))
const hashes={}
for(const p of paths){
 assert(lstatSync(join(src,p)).isFile())
 hashes[p]=sha(readFileSync(join(src,p)))
}
const inputs=read(join(import.meta.dirname,'input/input.json')).files
const changes=paths.filter(p=>hashes[p]!==inputs['projects/'+app+'/'+p])
const removed=Object.keys(inputs).filter(k=>k.startsWith('projects/'+app+'/bundle/')).map(k=>k.slice(('projects/'+app+'/').length)).filter(p=>!(p in hashes))
assert(!removed.length,'Missing input assets '+removed.join(','))
if(changes.length){
 assert(lstatSync(join(src,'changed.sha256')).isFile(),'No change manifest')
 const approved=new Map(readFileSync(join(src,'changed.sha256'),'utf8').trim().split('\n').map(line=>{
  const m=line.match(/^([0-9a-f]{64})  (bundle\/.+)$/)
  assert(m,'Unsupported change receipt')
  return [m[2],m[1]]
 }))
 for(const key of changes)assert.equal(hashes[key],approved.get(key),'Unapproved change '+key)
 for(const [key,hash] of approved)assert.equal(hashes[key],hash,'Stale change receipt '+key)
}
writeFileSync(join(root,'inputs.json'),JSON.stringify({app,hashes,changes},null,2)+'\n')
for(const mode of modern?['legacy','modern']:['legacy']){
 const folder=join(root,mode),cwd=join(folder,'src'),dist=join(folder,'dist')
 mkdirSync(cwd,{recursive:true})
 for(const p of paths){
  mkdirSync(resolve(cwd,p,'..'),{recursive:true})
  const bytes=readFileSync(join(src,p))
  assert.equal(sha(bytes),hashes[p])
  writeFileSync(join(cwd,p),mode==='legacy'&&p==='bundle/bridge.js'?generated.outputFiles[0].contents:bytes)
 }
 writeFileSync(join(cwd,'.gitignore'),'dist/\n')
 const git=(...args)=>run('git',args,{cwd,env}).toString().trim()
 git('init','-q','-b','main')
 git('add','-f','bundle','.gitignore','package.json')
 git('-c','user.name=Private build','-c','user.email=build@example.invalid','commit','-qm','Pack '+app+' client for '+mode)
 const commit=git('rev-parse','HEAD')
 if(mode==='legacy'){
   await packRelease({appId:known.appId,recipe:pkg.fungi.build,sourceDirectory:cwd,sourceRevision:'git:'+commit,outDirectory:dist})
 } else {
   const builder=realpathSync(join(modern,'node_modules/create-fungi-app'))
   assert.equal(read(join(builder,'package.json')).version,'0.0.437')
   run(process.execPath,[join(builder,'dist/app-cli.js'),'build'],{cwd,env,stdio:['ignore',2,2]})
   renameSync(join(cwd,'dist'),dist)
 }
 const release=parseRelease(read(join(dist,'release.json')))
 const files=new Set(readdirSync(join(dist,'artifacts')))
 const artifact=ref=>{
  const name=ref.split(':')[1];assert(/^[a-zA-Z0-9.-]+$/.test(name))
  files.delete(name)
  return readFileSync(join(dist,'artifacts',name))
 }
 await verifyRelease({get:artifact},release)
 assert.equal(release.appId,known.appId)
 const rawRoot=JSON.parse(artifact(release.artifact.artifactRef))
 assert.deepEqual(rawRoot.declaration,pkg.fungi.app)
 assert.deepEqual(Object.keys(rawRoot).sort(),['declaration','format','ui'])
 const assets=JSON.parse(artifact(rawRoot.ui.artifactRef)).assets
 assert.deepEqual(assets.map(x=>'bundle'+x.path).sort(),paths.filter(p=>p.startsWith('bundle/')))
 for(const a of assets){
   const body=artifact(a.artifactRef)
   assert(body.equals(readFileSync(join(cwd,'bundle'+a.path))),a.path)
 }
 assert.equal(files.size,0,'Unreferenced artifacts')
 assert.equal(git('status','--porcelain'),'')
 const receipt={app,mode,appId:known.appId,releaseId:release.releaseId,commit,capture:release.artifact.provenance.sourceRevision,sourceChanges:changes,ui:rawRoot.ui.digest,digest:release.artifact.artifactDigest,matchedOriginalRoot:release.artifact.artifactDigest===known.digest,bridge:sha(readFileSync(join(cwd,'bundle/bridge.js'))),assets:assets.length,artifactCount:readdirSync(join(dist,'artifacts')).length,total:assets.reduce((n,x)=>n+x.byteLength,0),declaration:rawRoot.declaration}
 writeFileSync(join(folder,'receipt.json'),JSON.stringify(receipt,null,2)+'\n')
 console.log(JSON.stringify(receipt))
}
