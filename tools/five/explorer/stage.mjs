import {readFileSync,copyFileSync,mkdirSync,existsSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {spinPresetById} from '../spin/upstream/src/lib/spin-presets.mjs'
import {packArtwork} from '../spin/upstream/src/lib/spin-dining.mjs'

export function stageCovers(ui){
 const here=import.meta.dirname
 const manifest=JSON.parse(readFileSync(join(here,'covers.json')))
 const expected=new Set(Object.keys(spinPresetById).filter(id=>id!=='custom').map(id=>packArtwork(id,true)))
 assert.deepEqual(new Set(Object.keys(manifest)),expected)
 for(const path of expected){
  assert(/^\/(campaign\/spin\/[a-z]+|spin-brand\/packs)\/[a-z0-9-]+\.webp$/.test(path),path)
  const dest=join(ui,path)
  if(!existsSync(dest)){
   mkdirSync(dirname(dest),{recursive:true})
   copyFileSync(join(here,'art',path),dest)
  }
  assert.equal(createHash('sha256').update(readFileSync(dest)).digest('hex'),manifest[path],path)
 }
}
