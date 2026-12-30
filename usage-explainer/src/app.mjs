import {compare,demo,parse} from './backend/compare.mjs'
let host
const $=id=>document.getElementById(id), fields=[$('first'),$('last')]
const numbers=new Intl.NumberFormat('en-AU')
const fmt=n=>numbers.format(n), signed=n=>(n>0?'+':'')+fmt(n)
let checked=null,previous=null,pending=0
const current=()=>fields.map(e=>e.value)
let expanded=false
$('expand').onclick=()=>{
 expanded=!expanded
 calculate()
}
function stale(){
 expanded=false
 $('expand').hidden=true
 $('manual').hidden=true;$('copy').value=''
 $('state').textContent='Previous result • compare to update'
 $('save').disabled=true
 $('warning').textContent=''
}
function set(lines){
 fields.forEach((f,i)=>{f.value=lines[i]})
 stale()
}
function calculate(){
 try{
  const pair=current()
  const result=compare(...pair)
  checked={input:pair,result}
  $('warning').textContent=''
  $('state').textContent=pair.every((s,i)=>s===demo[i])?'Fictional example':'Current comparison'
  $('net').textContent=result.delta===null?'No matched counts':signed(result.delta)+' requests'
  $('dates').textContent=result.earlier+' → '+result.later+' UTC'+(result.comparable?' · '+fmt(result.first)+' → '+fmt(result.last)+' across '+result.comparable+' matched':'')
  $('heading').textContent=result.comparable?'Largest changes':'Use measured counts for the same aliases on both days.'
  $('lines').replaceChildren()
  const scale=Math.abs(result.changes[0]?.delta)||1
  $('expand').hidden=result.changes.length<=3
  $('expand').textContent=expanded?'Show largest three':'Show all '+result.changes.length+' changes'
  $('expand').setAttribute('aria-expanded',String(expanded))
  $('heading').textContent=expanded?'All changes':$('heading').textContent
  for(const x of result.changes.slice(0,expanded?result.changes.length:3)){
   const li=document.createElement('li'),line=document.createElement('div'),name=document.createElement('b'),value=document.createElement('strong')
   name.textContent=x.id
   value.textContent=signed(x.delta)
   line.append(name,value)
   const bar=document.createElement('span'),change=document.createElement('i')
   bar.className='bar';bar.setAttribute('aria-hidden','true')
   const w=Math.abs(x.delta)*50/scale
   change.style.width=w+'%';change.style.marginLeft=(x.delta>=0?50:50-w)+'%'
   if(x.delta<0)change.className='fall'
   bar.append(change)
   li.append(line,bar,fmt(x.earlier)+' → '+fmt(x.later))
   $('lines').append(li)
  }
  const describe=(n,estimate)=>n!==null?fmt(n):estimate!==null?'estimated '+fmt(estimate):'missing'
  $('missing').textContent=result.unknown.length?'Excluded from the change':'All services matched.'
  $('excluded').replaceChildren(...result.unknown.map(x=>{
    const li=document.createElement('li')
    li.textContent=x.id+' · '+describe(x.earlier,x.earlierEstimate)+' → '+describe(x.later,x.laterEstimate)
    return li
  }))
  $('save').disabled=false
  return true
 }catch(e){stale();$('warning').textContent=e.message;return false}
}
function remember(){previous=current();$('undo').disabled=false}
function show(){if(calculate())$('net').focus()}
$('net').tabIndex=-1
$('compare').onclick=show
$('example').onclick=()=>{remember();set(demo);show()}
$('undo').onclick=()=>{if(previous){set(previous);previous=null;$('undo').disabled=true;show()}}
$('save').onclick=async()=>{
 if(!checked||$('save').disabled)return
 const name='usage-'+checked.result.later+'.json',text=JSON.stringify(checked,null,2)
 if(window.parent!==window){
  try{
   if(host&&(await host.ui.requestBrowserAction({kind:'saveFile',bytes:new TextEncoder().encode(text),name,mime:'application/json'})).kind==='saved')return
  }catch{}
  $('manual').hidden=false;$('copy').value=text;$('copy').focus();$('copy').select()
  return
 }
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(checked,null,2)],{type:'application/json'}))
 a.download='usage-'+checked.result.later+'.json'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
fields.forEach((field,i)=>{
 field.oninput=stale
 const input=$(i?'b':'a')
 input.onchange=async()=>{
  const f=input.files?.[0];input.value=''
  if(!f)return
  const before=field.value
  input.disabled=true
  pending++;$('compare').disabled=true;$('warning').textContent='Reading file…'
  try{
   if(f.size>8192)throw Error('Choose a text file up to 8 KiB.')
   const text=await f.text()
   parse(text)
   if(field.value!==before)throw Error('Your edit was kept. Choose the file again to replace it.')
   remember();field.value=text;stale()
  }catch(e){$('warning').textContent=(i?'Later':'Earlier')+' file • '+e.message}
  finally{input.disabled=false;pending--;$('compare').disabled=!!pending}
 }
})
set(demo);calculate()
$('report').onchange=async()=>{
 const f=$('report').files?.[0]
 $('report').value=''
 if(!f)return
 const start=current()
 try{
  if(f.size>131072)throw Error('Choose a report up to 128 KiB.')
  const {input}=JSON.parse(await f.text())
  if(!Array.isArray(input)||input.length!==2)throw Error('Choose a saved Usage Explainer report.')
  compare(...input)
  if(current().some((line,i)=>line!==start[i]))throw Error('Your edits were kept. Reopen the file to replace them.')
  remember();set(input);show()
 }catch(e){$('warning').textContent=e instanceof SyntaxError?'Choose a valid JSON report.':e.message}
}
if(window.parent!==window){
 import('@fungi.computer/agar-browser').then(({connectApp})=>connectApp({host:'parent'}))
 .then(session=>{host=session;window.addEventListener('pagehide',()=>session.dispose(),{once:true})})
 .catch(()=>console.warn('Host unavailable. Compare the days locally.'))
}
