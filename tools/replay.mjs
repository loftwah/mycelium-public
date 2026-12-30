import assert from 'node:assert/strict'
import fs from 'node:fs'
import {analyse,bulk,example,staticRules,staticExample,maxBytes} from '../migration-map/migration-map/plan.js'
import {fresh,position,place,result,routes} from '../dock-drop/engine.js'

function inspect(plan) {
 const r=analyse(plan)
 return {ready:r.ready, validMoves:r.rows.filter(v=>!v.errors.length&&v.disposition==='move').length, blocked:r.rows.filter(v=>v.errors.length).map(v=>v.id)}
}
function replay(route,times) {
 assert.ok(Array.isArray(times)&&times.length===4&&times.every(t=>Number.isFinite(t)&&t>=0&&t<60))
 let s=fresh()
 for(const t of times)s=place(s,position(s,t,route.pace),route.rescue)
 const {height,points,perfect}=result(s,route)
 assert.equal(fresh().points,0)
 return {height,points,perfect}
}
const [, , action, arg]=process.argv
if(action==='check'){
 const plan=example()
 assert.deepEqual(inspect(plan),{ready:false,validMoves:1,blocked:[3,4]})
 assert.throws(()=>bulk(plan))
 plan.rows[2].current.to='/about/editorial-policy/'
 plan.rows[3].current.action='exclude'
 plan.rows[3].current.reason='Requires a Worker to handle a query URL.'
 assert.ok(inspect(plan).ready)
 assert.match(bulk(plan),/about\/editorial-policy/)
 const staticPlan=JSON.parse(fs.readFileSync(new URL('../example-plan.json',import.meta.url),'utf8'))
 assert.deepEqual(staticPlan,staticExample())
 assert.equal(staticRules(staticPlan),fs.readFileSync(new URL('../example-redirects.txt',import.meta.url),'utf8'))
 for(const mode of ['cycle','collision']){
  const bad=structuredClone(staticPlan)
  const [a,b]=bad.rows
  if(mode==='cycle'){a.current.to=b.current.from;b.current.to=a.current.from}
  else b.current.from=a.current.from
  assert.equal(inspect(bad).ready,false)
  assert.throws(()=>staticRules(bad))
  console.log(mode,inspect(bad))
 }
 const times=[.35,.65,.65,.01]
 const steady=replay(routes.sunset,times), swell=replay(routes.polar,times)
 assert.deepEqual(steady,{height:3,points:45,perfect:1})
 assert.deepEqual(swell,{height:3,points:30,perfect:0})
 assert.throws(()=>replay(routes.sunset,[1,2,3,-1]))
 console.log('map',inspect(plan),'export matched, invalid refused, restart zero',{steady,swell})
}else if(action==='map'){
 try{
 const stat=fs.statSync(arg)
 if(!stat.isFile()||stat.size>maxBytes)throw Error()
 console.log(JSON.stringify(inspect(JSON.parse(fs.readFileSync(arg,'utf8')))))
 }catch{console.error('Use a valid local Migration Map JSON plan up to 2 MiB.');process.exitCode=1}
}else if(action==='dock'){
 try{
 if(arg.length>150)throw Error()
 const times=JSON.parse(arg)
 console.log(JSON.stringify({sunset:replay(routes.sunset,times),polar:replay(routes.polar,times)}))
 }catch{ console.error('Use four per-load drop times in seconds, with a final miss on both routes.');process.exitCode=1}
}else console.log('Use check, map <plan.json> or dock "[0.35,0.65,0.65,0.01]"')
