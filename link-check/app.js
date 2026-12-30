import {inspect,compareChecks} from './src/backend/check.mjs'
import example from './example.json'
const el=id=>document.getElementById(id)
let previous,analysis,baseline
const input=el('head')
function reset(){analysis=null;el('empty').hidden=false;el('output').hidden=true;el('report').hidden=true;el('notice').textContent='';el('error').textContent='';el('result').textContent='Share preview'}
input.oninput=reset
function check(){
 reset()
 try{
  const a=analysis=inspect(input.value)
  const fields=[['Browser tab',a.page],['Open Graph',a.social],['Image address',a.image],['Description',a.description],['X title',a.titleX||a.social],['X image',a.alternate||a.image]]
  el('card').replaceChildren()
  for(const [label,value] of fields){
   const row=document.createElement('div'),tag=document.createElement('small'),text=document.createElement('strong')
   tag.textContent=label;text.textContent=value||'Missing';row.append(tag,text);el('card').append(row)
  }
  el('warnings').replaceChildren(...a.problems.map(s=>{const item=document.createElement('li');item.textContent=s;return item}))
  el('result').textContent=a.problems.length?'Review '+a.problems.length+(a.problems.length===1?' item':' items'):'No markup warnings'
  el('report').value=['Link Check · '+new Date().toISOString(),'Untrusted metadata. No network requests. Images and platform rendering unverified.',...fields.map(([k,v])=>k+' — '+(v||'Missing')),...(a.problems.length?a.problems:['No markup warnings'])].join('\n')
  compare()
  el('empty').hidden=true;el('output').hidden=false;el('result').focus()
 }catch(e){el('error').textContent=e.message;input.focus()}
}
for(const id of ['before','after'])el(id).onclick=()=>{previous=input.value;el('undo').disabled=false;input.value=example[id];check()}
el('undo').onclick=()=>{input.value=previous;el('undo').disabled=true;reset();input.focus()}
el('inspect').onclick=check
el('copy').onclick=async()=>{
 const current=analysis
 try{await navigator.clipboard.writeText(el('report').value);if(current===analysis)el('notice').textContent='Report copied.'}
 catch{if(current===analysis){el('report').hidden=false;el('report').focus();el('report').select();el('notice').textContent='Use Copy on the selected report.'}}
}
import {save} from './oyster-frame.js'
el('save').onclick=async()=>{
 const current=analysis
 const saved=await save(el('report').value).catch(()=>false)
 if(current!==analysis)return
 if(saved)el('notice').textContent='Save requested. Check your downloads.'
 else{el('report').hidden=false;el('report').focus();el('report').select();el('notice').textContent='The file was not saved. Copy the selected report instead.'}
}

let fileRead = 0
el('open').onchange = async event => {
 const file = event.target.files?.[0]
 event.target.value = ''
 if (!file) return
 const ticket = ++fileRead, before = input.value
 try {
  if (file.size > 128000) throw Error()
  const text = await file.text()
  if (ticket !== fileRead) return
  if (input.value !== before) throw Error()
  inspect(text)
  previous = input.value
  el('undo').disabled = false
  input.value = text
  check()
 } catch {
  if (ticket === fileRead) el('error').textContent='Your edits are safe. Choose a saved page head with up to 32,000 characters.'
 }
}


function compare(){
 const lines=baseline?compareChecks(baseline,analysis):[]
 el('clear').hidden=!baseline
 el('pin').textContent=baseline?'Replace first check':'Keep for comparison'
 el('difference').textContent=lines.join(' ')
 if (lines.length) el('report').value+='\n'+lines.join('\n')
}
el('pin').onclick=()=>{
 baseline=analysis
 check()
 el('difference').textContent='First check kept. Edit the markup or load another file, then check again.'
}
el('clear').onclick=()=>{baseline=undefined;check()}
