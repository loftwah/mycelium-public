'use strict'
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict'), crypto=require('node:crypto')
const here=__dirname
const original=path.resolve(process.env.ORIGINALS||path.join(here,'../../originals'))
const repo=path.resolve(process.env.APP_COMPOSER||here)
const esbuild=require(require.resolve('esbuild',{paths:[path.join(here,'../legacy')]}))
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const read=f=>fs.readFileSync(f,'utf8')
const list=read(path.join(original,'list.json'))
assert.equal(sha(list),'df1c8fc1835694d418cbf75ea0480842f0bd2ab6bb9040a6f476ed9d1d00a151','Unexpected catalogue input')
const manifest=JSON.parse(read(path.join(repo,'public/campaign/spin/arcade/artwork.json')))
const app=path.join(original,'projects/share'),bundle=path.join(app,'bundle')
const src=path.join(repo,'src/lib')
const services=esbuild.buildSync({stdin:{contents:'export {galleryPage,artworkFilters,artworkLabel} from "./share-gallery.ts";export {artworkRevision} from "./share-catalogue-asset.ts"',resolveDir:src,loader:'ts'},nodePaths:[path.resolve(here,'node_modules')],bundle:true,platform:'browser',format:'iife',globalName:'catalogueServices',minify:true,write:false}).outputFiles[0].text
const {artworkRevision}=Function(services+';return catalogueServices')()
async function compile(stage='production',wall=path.join(here,'wall.js')){
 const data=JSON.parse(list),seen=new Set()
 let originals=0,thumbnails=0
 for(const x of data){
  assert(!seen.has(x.assetId)&&!x.hiddenFromGallery);seen.add(x.assetId)
  for(const key of ['full','thumb'])if(x[key]){
   const f=path.resolve(app,'bundle',x[key])
   assert(f.startsWith(path.join(app,'bundle')+'/'))
   const hash=sha(fs.readFileSync(f))
   if(key==='thumb'){thumbnails++;x.thumbHash=hash;continue}
   assert.equal(hash,x.original.sha256)
   assert.deepEqual(manifest.artwork.find(a=>a.url===x.original.url),x.original)
   x.sourceCredit=manifest.credit
   originals++
  }
 }
 assert.deepEqual([data.length,thumbnails,originals],[3859,193,21])
 const retired=stage==='production'?[]:require('./overlay.cjs')(data,stage)
 for(const x of data){
  x.revision=await artworkRevision(x)
  x.record=sha(JSON.stringify(x))
 }
 const payload=JSON.stringify({data,retired,stage})
 const digest=sha(payload)
 const js='(()=>{'+services+';const {galleryPage,artworkFilters,artworkLabel}=catalogueServices;const snapshot='+JSON.stringify(payload)+', catalogue="'+digest+'";\n'+read(wall)+'\n})()'
 return {js,digest,stage,data,poster:data.find(x=>x.assetId==='composer-spin-arcade-all')}
}
async function build(){
 const {js,digest,poster}=await compile()
 const html=read(path.join(bundle,'index.html')).replace('<script src="./bridge.js"></script>','<script src="./connect.js"></script>')
 assert(html.includes('./connect.js'))
 fs.writeFileSync(path.join(bundle,'index.html'),html)
 fs.copyFileSync(path.join(here,'connect.js'),path.join(bundle,'connect.js'))
 fs.writeFileSync(path.join(bundle,'gallery.js'),js)
 console.log({esbuild:esbuild.version,digest,revision:poster.revision,record:poster.record,credit:poster.credit,sourceCredit:poster.sourceCredit,sha256:poster.original.sha256})
}
if(require.main===module)build().catch(e=>{console.error(e);process.exitCode=1})
module.exports={compile}
