import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {bundle} from './tools.mjs'
import {resolve} from 'node:path'
import {runInNewContext} from 'node:vm'
process.env.ORIGINALS=resolve(process.argv[2])
const {compile}=await import('../share/build.cjs')
const {data,digest}=await compile()
const window={}
const code=bundle([...data,{assetId:'hidden',hiddenFromGallery:true}],digest)
runInNewContext(new TextDecoder().decode(code),{window,URL,URLSearchParams})
const {makeMaestroBoard:make,resolveMaestroBoard:open,parseMaestroLink:parse}=window
const ids=['fast-food','sunbury','torquay','essendon','rockingham'].map(x=>'composer-spin-arcade-'+x)
for(const slots of [true,false])for(let n=1;n<=4;n++){
 const board=make(ids.slice(0,n).reverse(),slots)
 const result=open(JSON.parse(JSON.stringify(board.file)))
 assert.deepEqual(structuredClone(result.pieces),structuredClone(board.pieces))
 assert.deepEqual(structuredClone(parse(result.url).pieces),structuredClone(result.pieces))
 assert.equal(result.pieces[0].id,ids[n-1])
 assert.equal(result.slots,slots)
 if(n>1)assert.equal(new URL(board.spinUrl).searchParams.get('display')==='slots',slots)
 for(const k of ['revision','record','id','title','credit','sourceUrl','__proto__']){
  const file=structuredClone(board.file)
  Object.defineProperty(file.records[n-1],k,{value:'fake',enumerable:true})
  assert.throws(()=>open(file))
 }
 for(const extra of [{catalogue:'stale'},{format:0},{url:board.url},{slots:1}])assert.throws(()=>open({...board.file,...extra}))
}
for(const bad of [[],ids,[ids[0],ids[0]],['hidden'],['live-foo'],[ids[0],'missing'],[''],['../']])assert.throws(()=>make(bad))
const good=make(ids.slice(0,2))
for(const bad of [good.url+'#x',good.url+'&board=x',good.url+'&x=1',good.url.replace('https','http'),good.url.replace('composer','user@composer'),good.url.replace('com/','com.example/'),'javascript:void(0)'])assert.throws(()=>parse(bad))
if(process.argv[3]){
 const publicRows=JSON.parse(readFileSync(process.argv[3]))
 assert.equal(publicRows.length,2)
 for(const [i,row] of publicRows.entries())for(const k of ['id','title','alt','credit','revision'])assert.equal(good.pieces[i][k],row[k],k)
 console.log('PASS matched two original public shortlist records including credits and revisions')
}
console.log('PASS ordered board references, canonical URL, wheel, reels, tampering, partial, hidden and stale rejection',data.length,code.length)
