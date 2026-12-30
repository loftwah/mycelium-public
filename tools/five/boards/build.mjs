import {invitations} from "./paired/invitations.mjs"
import {detail} from "../catalogue/detail/stage.mjs"
import {buildReactions} from '../sheets/reaction-build.mjs'
import {stageCovers} from "../explorer/stage.mjs"
import {previews} from '../catalogue/preview-stage.mjs'
import {installArchive,galleryFiles} from '../catalogue/stage.mjs'
import {stageKeeps} from '../keeps/stage.mjs'
import {campaigns,galleryOriginals} from '../campaigns/stage.mjs'
import {sheets,privateWall} from '../sheets/stage.mjs'
import {prepare,board} from '../reviews/stage.mjs'
import {stage} from '../instruments/stage.mjs'
import {execFileSync} from 'node:child_process'
import {resolve,join} from 'node:path'
import {mkdirSync,copyFileSync,cpSync,writeFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {bundle} from './tools.mjs'
import routes from './paired/stage.cjs'
const paired=process.argv[4]==='paired'
const here=import.meta.dirname,authority=join(here,'../authority')
const [assets,root]=process.argv.slice(2,4).map(x=>resolve(x))
process.env.ORIGINALS=assets
const {compile}=await import('../share/build.cjs')
const {js,data,digest}=await compile('production',join(here,'../live/wall.js'))
const boardTools=bundle(data,digest)
const read=file=>readFileSync(file,'utf8')
function insert(src,needle,addition){
 assert.equal(src.split(needle).length,2,'Original integration point changed: '+needle)
 return src.replace(needle,()=>addition+needle)
}
mkdirSync(root)
const run=(script,...args)=>execFileSync(process.execPath,[script,...args],{cwd:script==='spin-build.cjs'?join(authority,'ui'):authority,stdio:'inherit'})
for(const edition of paired?['spin','sheets']:process.argv.length===4?['spin','share']:process.argv.slice(4)){
 const review=['reviews','sheets'].includes(edition),name=review?'share':edition
 assert(['spin','share'].includes(name))
 const spin=name==='spin',out=join(root,name),source=join(assets,'projects',name)
 mkdirSync(out)
 const backend=spin||review?join(out,'backend'):join(here,'../live/backend')
 if(spin){run('prepare.mjs',backend);stageKeeps(backend)}
 if(review)prepare(backend,data)
 if(edition==='sheets'){installArchive(backend,data);buildReactions(backend,data);if(paired)routes.backend(backend)}
 for(const [mode,sdk] of [['legacy',resolve(here,'../legacy')],['modern',resolve(here,'../../../spin-draw')]]){
  const client=join(out,mode+'-client'),ui=join(client,'bundle')
  mkdirSync(client)
  copyFileSync(join(source,'package.json'),join(client,'package.json'))
  cpSync(join(source,'bundle'),ui,{recursive:true})
  if(edition==='sheets')cpSync(join(here,'../campaigns/originals'),join(ui,'campaign-originals'),{recursive:true})
  if(spin){
   // Use the checked Share preview bytes. No network request or URL from an imported file.
   const thumbs=data.filter(x=>x.thumb)
   const dir=join(ui,'board-thumbs')
   mkdirSync(dir)
   for(const {assetId,thumb} of thumbs){
     assert(/^[a-z0-9-]+$/.test(assetId)&&thumb.endsWith('.webp'))
     copyFileSync(join(assets,'projects/share/bundle',thumb),join(dir,assetId+'.webp'))
   }
   stageCovers(ui);if(paired){invitations(ui);routes.coverIndex(ui)}stage(ui);run('spin-build.cjs',ui,'boards',...(paired?['paired']:[]))}
  else {
   const gallery=insert(js,'\n // The archive is immutable.', '\n;{\n'+(edition==='sheets'?sheets(board(paired?routes.share(read(join(here,'share.js'))):read(join(here,'share.js')))):review?board(read(join(here,'share.js'))):read(join(here,'share.js')))+'\n}\n')
   writeFileSync(join(ui,'gallery.js'),edition==='sheets'?detail(galleryFiles(galleryOriginals(privateWall(insert(gallery,'\n // The archive is immutable.',campaigns())),data,ui))):gallery)
   if(paired)writeFileSync(join(ui,'gallery.js'),routes.gallery(read(join(ui,'gallery.js'))))
   execFileSync(process.execPath,['--check',join(ui,'gallery.js')])
   copyFileSync(join(here,'../live/connect.js'),join(ui,'connect.js'))
  }
  const html=join(ui,'index.html')
  writeFileSync(html,insert(read(html),'<script src="./connect.js">','<script src="./boards.js"></script>'))
  const pictures=read(join(here,'pictures.js')).replace('/*pictureIndex*/ []',()=>JSON.stringify(previews.map(({id,size,sha,ext})=>[id,[size,sha,ext]])))
  writeFileSync(join(ui,'boards.js'),spin?Buffer.concat([boardTools,Buffer.from(';window.boardThumbs=new Set('+JSON.stringify(data.filter(x=>x.thumb).map(x=>x.assetId))+');'),Buffer.from(paired?routes.pictures(pictures):pictures)]):boardTools)
  if(edition==='sheets'){
   const file=join(client,'package.json'),pkg=JSON.parse(read(file))
   pkg.fungi.app.storage=[{key:'archive-view',scopes:['member'],maxBytes:4096}]
   writeFileSync(file,JSON.stringify(pkg,null,2)+'\n')
  }
  const args=paired?['paired']:[]
  if(paired){
    const file=join(client,'package.json'),pkg=JSON.parse(read(file))
    Object.assign(pkg.fungi.app,routes.declaration(name))
    writeFileSync(file,JSON.stringify(pkg,null,2)+'\n')
  }
  run('make-bridge.mjs',sdk,join(ui,'bridge.js'),name,edition,...args)
  run('pack.mjs',client,backend,join(out,mode),sdk,...args)
 }
}
