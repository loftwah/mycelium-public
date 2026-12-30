import {sendPoster,manualPicture} from './export.mjs'
import {rank,sample} from './backend/rank.mjs'
const el=id=>document.getElementById(id), c=el('poster'),g=c.getContext('2d')
const colours={Ink:['#201448','#c9b4ff','#ff6745','#f2f4ff'],Flame:['#361423','#fffbf7','#ffa991','#ff5427'],Tide:['#012d34','#6beac0','#b0f6ff','#fcfdff']}
let history=[],host,version=0
const fields=[]
const read=()=>({title:el('title').value,items:fields.map(f=>f.value),ink:el('ink').value})
function remember(){history.push(read());if(history.length>50)history.shift();el('undo').disabled=false}
function show(state){
 el('title').value=state.title
 fields.forEach((f,i)=>f.value=state.items[i])
 el('ink').value=state.ink
 redraw()
}
function swap(i,j){
 remember()
 const values=read()
 ;[values.items[i],values.items[j]]=[values.items[j],values.items[i]]
 show(values)
 el('status').textContent='Swapped places '+(i+1)+' and '+(j+1)+'.'
}
for(let i=0;i<9;i++){
 const row=document.createElement('div'),label=document.createElement('label'),input=document.createElement('input')
 row.className='row'
 input.id='p'+i;input.maxLength=36;input.autocomplete='off';input.setAttribute('aria-label','Place '+(i+1))
 label.htmlFor=input.id;label.textContent=String(i+1).padStart(2,'0')
 fields.push(input);row.append(label,input)
 for(const d of [-1,1]){
  const btn=document.createElement('button')
  btn.textContent=d===-1?'↑':'↓'
  btn.setAttribute('aria-label','Move '+(i+1)+(d===-1?' up':' down'))
  btn.disabled=i+d<0||i+d>8
  btn.onclick=()=>{swap(i,i+d);fields[i+d].focus()}
  row.append(btn)
 }
 el('fields').append(row)
}
function fit(text,x,y,width,size,colour){
 g.fillStyle=colour
 do{g.font='800 '+size--+'px "Helvetica Neue",Arial,sans-serif'}while(size>28&&g.measureText(text).width>width)
 g.fillText(text,x,y,width)
}
function wrap(s){
 const words=s.split(' '),parts=[]
 let line=''
 for(const w of words){
  if(line&&Array.from(line+' '+w).length>13){parts.push(line);line=''}
  if(Array.from(w).length>14){
   const glyphs=Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(w),g=>g.segment)
   while(glyphs.length>13)parts.push(glyphs.splice(0,12).join(''))
   line=glyphs.join('')
  }else line=line?line+' '+w:w
 }
 if(line)parts.push(line)
 return parts
}
function paint({title,labels,alt},ink){
 const p=colours[ink]
 g.fillStyle=p[0];g.fillRect(0,0,1800,2100)
 fit('YOUR TOP NINE',72,110,650,62,p[1])
 for(let i=0;i<9;i++){g.fillStyle=p[i%3+1];g.fillRect(1300+i*48,60,38,54)}
 fit(title,68,302,1664,167,p[3])
 labels.forEach((label,i)=>{
  const x=69+i%3*558,y=388+Math.floor(i/3)*556
  const seed=Array.from(label).reduce((a,b)=>(a*31+b.codePointAt(0))%997,0)
  g.save();g.translate(x,y)
  g.fillStyle=p[(i+Math.floor(i/3))%3+1];g.fillRect(0,0,544,542)
  g.beginPath();g.rect(0,0,544,542);g.clip()
  g.save();g.beginPath();g.rect(0,0,544,310);g.clip()
  g.translate(378,148);g.rotate((seed%24)*Math.PI/12)
  g.strokeStyle=p[0];g.lineWidth=15
  for(let j=1;j<9;j++){
   g.beginPath()
   if(seed%3===0)g.arc(0,0,j*26,0,Math.PI*1.8)
   if(seed%3===1)g.rect(-j*22,-j*22,j*44,j*44)
   if(seed%3===2){g.moveTo(-220,-220+49*j);g.bezierCurveTo(0,-420+j*49,0,20+j*49,220,-240+j*49)}
   g.stroke()
  }
  g.restore()
  g.fillStyle=p[0];g.fillRect(0,0,132,132);fit(String(i+1).padStart(2,'0'),17,91,100,72,p[3])
  g.fillStyle=p[0];g.fillRect(28,327,488,5)
  const lines=wrap(label),step=Math.min(79,177/lines.length)
  lines.forEach((line,j)=>fit(line,27,505-(lines.length-j-1)*step,490,Math.min(92,step+5),p[0]))
  g.restore()
 })
 c.setAttribute('aria-label',alt);el('alt').value=alt
}
function redraw(){
 version++;el('manual').hidden=true;el('manual').removeAttribute('src')
 el('status').textContent='';el('msg').textContent=''
 try{
  const state=read(),result=rank(state.title,state.items)
  paint(result,state.ink)
  el('board').value=JSON.stringify({format:'ranked-nine/1',...state},null,2)
  el('png').disabled=el('json').disabled=el('view').disabled=false
  if(el('fallback').open)manual()
 }catch(e){
  el('msg').textContent=e.message+' Your previous preview is still visible.'
  el('board').value=el('alt').value=''
  el('png').disabled=el('json').disabled=el('view').disabled=true
 }
}
for(const f of [el('title'),...fields,el('ink')]){
 f.onfocus=()=>f.dataset.entry=f.value
 f.oninput=()=>{if(f.dataset.entry!==undefined){const value=f.value;f.value=f.dataset.entry;remember();f.value=value;delete f.dataset.entry}redraw()}
}
el('swap').onclick=()=>swap(0,8)
el('undo').onclick=()=>{if(history.length)show(history.pop());el('undo').disabled=!history.length}
el('reset').onclick=()=>{remember();show(sample)}
el('edit').onclick=()=>el('title').focus()
el('view').onclick=()=>{c.focus();c.scrollIntoView({block:'start'})}
function manual(){
 if(el('png').disabled)return
 const ready=manualPicture(c,el('manual'),el('alt').value)
 el('picture-help').textContent=ready?'Hold the picture or right-click it to save.':'The picture isn’t ready. Save the board and reopen it to try again.'
 return ready
}
el('fallback').ontoggle=()=>{if(el('fallback').open&&el('manual').hidden)manual()}
el('load').onchange=async e=>{
 const f=e.target.files[0],v=version;e.target.value=''
 if(!f)return
 try{
  if(f.size>16384)throw Error()
  const x=JSON.parse(await f.text())
  if(x.format!=='ranked-nine/1'||!Object.hasOwn(colours,x.ink))throw Error()
  rank(x.title,x.items)
  if(version!==v)throw Error()
  remember();show(x);el('status').textContent='Board opened.'
 }catch{el('msg').textContent='Choose a saved Top Nine JSON file up to 16 KiB. Your edits are safe.'}
}
let saveId=0
async function save(poster){
 const name=poster?'top-nine.png':'top-nine.json'
 const mime=poster?'image/png':'application/json'
 const board=el('board').value
 const current=version,id=++saveId
 if(parent!==window){
  let result
  try{
   result=await (poster?sendPoster(host,c):host.ui.requestBrowserAction({
    kind:'saveFile',bytes:new TextEncoder().encode(board),name,mime
   }))
  }catch{ /* The host may not be connected. Keep manual saving available. */ }
  if(current!==version||id!==saveId)return
  if(result?.kind==='saved'){el('status').textContent='Save request accepted.';return}
  el('fallback').open=true
  if(poster&&manual()){
   el('status').textContent='Save the picture below by hand.'
   el('manual').scrollIntoView()
  }else{
   el('status').textContent=poster?'Picture unavailable. Save the editable board instead.':'Copy the board below into a JSON file.'
   el('board').focus();el('board').select()
  }
  return
 }
 const download=blob=>{
  if(!blob){
   if(current===version&&id===saveId)el('status').textContent='Could not save. Try Copy or save by hand.'
   return
  }
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  if(current===version&&id===saveId)el('status').textContent='Check your downloads for '+name+'.'
 }
 if(poster){try{c.toBlob(download,mime)}catch{download(null)}}
 else download(new Blob([board],{type:mime}))
}
el('png').onclick=()=>save(true)
el('json').onclick=()=>save(false)
show(sample)
if(parent!==window)import('@fungi.computer/agar-browser').then(({connectApp})=>connectApp({host:'parent'})).then(s=>{
 host=s;addEventListener('pagehide',()=>s.dispose(),{once:true})
}).catch(()=>console.warn('Host unavailable. Save by hand.'))

el('apply-list').onclick = () => {
 const current = read()
 const items = el('paste').value.trim().split(/\r?\n/)
 try {
  const {labels} = rank(current.title, items)
  remember()
  show({...current, items:labels})
  el('paste').closest('details').open = false
  fields[0].focus()
  el('status').textContent = 'Nine favourites added. Undo restores the previous list.'
 } catch (error) { el('msg').textContent = error.message }
}

import {themes} from './backend/rank.mjs'
for (const [name, preset] of Object.entries(themes)) {
 const button=document.createElement('button')
 button.textContent=name
 button.onclick=()=>{
  remember()
  show(preset)
  el('status').textContent=name+' loaded. Undo restores your last board.'
  el('title').focus()
  el('title').select()
 }
 el('templates').append(button)
}
