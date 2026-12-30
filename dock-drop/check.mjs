import assert from 'node:assert/strict'
import { fresh, coach, place } from './engine.js'
for(const w of [168,60,12,2]){
 const state={...fresh(),w,x:10}
 for(let x=-100;x<=100;x++) {
  const landed=place(state,x,'off')
  assert.equal(coach(state,x)==='Drop now', landed.combo===1)
 }
}

import {record, replay, preferences} from './runs.js'
import {routes} from './engine.js'
const times=[.352,.656,.656,.016]
for(const route of Object.values(routes)){
 const file=record(route,times)
 const run=replay(JSON.parse(JSON.stringify(file)))
 assert.equal(run.result.height,3)
 assert.equal(run.result.points,route.pace==='steady'?45:30)
 assert.equal(run.frames.at(-1).after.over,true)
 assert.deepEqual(run.file,file)
 for(const bad of [[],[0],[-1],['2'],[null],[Infinity],[86401],times.slice(0,-1),[...times,0],Array(4097).fill(.2)])
  assert.throws(()=>replay({...file,seconds:bad}))
 assert.throws(()=>replay({...file,points:500}))
 assert.throws(()=>replay({...file,settings:{...route,pace:'wind'}}))
}
for (const open of [()=>{throw Error('denied')},()=>({getItem:()=> '3',setItem:()=>{throw Error('full')}})]){
 const prefs=preferences(open)
 prefs.set('steady/three/points',45)
 assert.equal(prefs.get('steady/three/points'),'45')
 assert.notEqual(prefs.get('steady/three/height'),'45')
}
console.log('Two replay summaries, invalid files, denied storage and failed writes passed')
