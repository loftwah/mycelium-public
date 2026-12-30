import assert from 'node:assert/strict'
import {compare,demo,parse} from './src/backend/compare.mjs'
import {writeFileSync} from 'node:fs'
const first=compare(...demo)
assert.equal(first.first,4600)
assert.equal(first.last,7360)
assert.equal(first.delta,2760)
assert.deepEqual(first.changes.map(x=>x.delta),[3300,-1300,450,310])
assert.deepEqual(first.unknown.map(x=>x.id),['archive','search'])
assert.equal(compare(demo[0],demo[1].replace('5700','200')).delta,-2740)
for(const bad of ['','2026-02-29\nhelp 10','2026-12-09\nhelp 0\nhelp 1','2026-12-09\nhelp -1','2026-12-09\nhttps://example.org 12','2026-12-09\nhelp 1e10','0'.repeat(8193)])assert.throws(()=>parse(bad))
assert.equal(compare('2026-01-01\na 0','2026-01-02\na ?').delta,null)
assert.equal(compare('2026-01-01\na 0','2026-01-02\na 0').delta,0)
assert.throws(()=>compare(...demo.slice().reverse()))
demo.forEach((s,i)=>writeFileSync(i?'later.txt':'earlier.txt',s+'\n'))
console.log('Passed example, altered input, invalid input, unknown, explicit zero and reversed dates')
const estimates=compare('2026-01-01\na 0\nb ~0\nc 18','2026-01-02\na 13\nb 10\nc ~20')
assert.equal(estimates.delta,13)
assert.equal(estimates.comparable,1)
assert.deepEqual(estimates.unknown,[
 {id:'b',earlier:null,later:10,earlierEstimate:0,laterEstimate:null},
 {id:'c',earlier:18,later:null,earlierEstimate:null,laterEstimate:20}
])
for(const value of ['~','~?','~~1','~-1','~1e2'])assert.throws(()=>parse('2026-01-01\na '+value))
