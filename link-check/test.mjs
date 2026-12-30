import {inspect} from './src/backend/check.mjs'
import assert from 'node:assert/strict'
import sample from './example.json' with {type:'json'}
assert.equal(inspect(sample.before).problems.length,2)
assert.deepEqual(inspect(sample.after).problems,[])
for(const s of ['', 'https://pool.example', 'a'.repeat(32001),'<script><title>Ignored</title></script>','<body><title>Ignored</title>','<template><title>Ignored</title></template>'])assert.throws(()=>inspect(s))
for(const s of ['http://bad.example','https://u:p@bad.example','/photo','javascript:void(0)'])assert.ok(inspect(sample.after.replace('https://pool.example/swim.jpg',s)).problems.some(x=>x.includes('Replace og:image')))
assert.equal(inspect('<title>A &amp; B</title>').page,'A & B')
assert.equal(inspect('<title>Good</title><!-- <title>Bad</title> --><body><title>Bad</title>').page,'Good')
console.log('14 checks passed')
import {compareChecks} from './src/backend/check.mjs'
const diff=compareChecks(inspect(sample.before),inspect(sample.after))
assert.ok(diff[0].includes('image address'))
assert.ok(diff[1].includes('2 removed, 0 new'))
assert.ok(!diff.join(' ').includes('Night Swim'))
for (const field of ['og:image','twitter:image']) {
 for (const [address, expected] of [
  ['https://fiction:sample-marker@pool.example/flyer','[address withheld]'],
  ['https://pool.example/flyer?sig=sample-marker#view','https://pool.example/flyer'],
  ['https://pool.example/flyer&#35;sample-marker','https://pool.example/flyer'],
  ['/sample-marker','[address withheld]'],
  ['https://pool.example/flyer','https://pool.example/flyer']
 ]) {
  const result=inspect('<meta property="'+field+'" content="'+address+'">')
  assert.equal(result[field==='og:image'?'image':'alternate'],expected)
  assert.ok(!JSON.stringify(result).includes('sample-marker'))
 }
}
console.log('Both image fields withhold rejected addresses, queries and fragments')
