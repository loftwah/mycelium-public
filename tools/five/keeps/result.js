// A local or member ID cannot be opened on Maestro. Keep the original stage
// button, but offer portable files and explicit disclosure instead of a URL.
;(()=>{
 const button=get('share')
 const sheet=document.createElement('dialog')
 sheet.id='result-sheet'
 sheet.setAttribute('aria-labelledby','result-title')
 sheet.innerHTML=`
 <header><h2 id="result-title">Share result</h2><button type="button" id="exit-result">Close</button></header>
 <section><small>01 &nbsp; RESULT ONLY</small>
 <canvas width="1080" height="540" role="img"></canvas>
 <textarea readonly rows="2" aria-label="Result caption"></textarea>
 <div><button type="button" id="caption-copy">Copy caption</button><button type="button" id="card-save">Save PNG</button></div></section>
 <section><small>02 &nbsp; KEEP OR REVISIT</small>
 <p>The file includes the question, every choice and the draw history. Anyone with it can check the result in Spin using Open result.</p>
 <div><button type="button" id="record-save">Save full record</button><button type="button" id="record-open">Open result</button></div>
 <p id="account-note">Keeping a draw adds a shortcut for this Oyster account until the draw expires.</p>
 <div><button type="button" id="record-keep">Keep draw</button><button type="button" id="record-list">Kept draws</button><button type="button" id="record-ticket">Agent access…</button></div>
 </section><output role="status"></output>`
 document.body.append(sheet)
 const style=document.createElement('style')
 style.textContent=`
 [data-share][data-finished]{display:inline-flex!important;align-items:center;justify-content:center}
 #result-sheet{box-sizing:border-box;inset:0;margin:auto;padding:0 16px 12px;max-height:94dvh;width:min(94vw,480px);border:1px solid #606168;border-radius:16px;background:#1b1c20;color:white;text-align:left;font:500 15px/1.4 system-ui;overflow:auto}
 #result-sheet::backdrop{background:#090a10bd}
 #result-sheet header,#result-sheet div{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
 #result-sheet header{position:sticky;top:0;background:#1b1c20;padding:12px 0;justify-content:space-between}
 #result-sheet h2{margin:0;font:750 22px system-ui;color:white}
 #result-sheet section{padding:12px 0;border-top:1px solid #50515b}
 #result-sheet div+div{margin-top:8px}
 #result-sheet small{font:700 13px monospace;color:#c3fc80}
 #result-sheet p{margin:8px 0;color:#e1e1e5}
 #result-sheet canvas,#result-sheet textarea{display:block;width:100%;height:auto;margin:8px 0;box-sizing:border-box;border-radius:8px}
 #result-sheet textarea{min-height:0;height:4em;background:#111216;color:white;padding:7px;font:inherit}
 #result-sheet button{min-height:44px;padding:8px 12px;font:650 14px system-ui;background:#edeef2;color:#191a1c;border:none;border-radius:7px;cursor:pointer}
 #result-sheet #card-save{background:#c3fc80}
 #result-sheet [hidden]{display:none!important}
 #result-sheet :focus-visible{outline:3px solid #85cfff;outline-offset:2px}
 #result-sheet output{display:block;position:sticky;bottom:0;background:#1b1c20;color:#c3fc80}
 `
 document.head.append(style)
 const canvas=sheet.querySelector('canvas'),ctx=canvas.getContext('2d')
 const caption=sheet.querySelector('textarea'),status=sheet.querySelector('output')
 const sync=syncBookmarks
 syncBookmarks=active=>{
  sync(active)
  button.toggleAttribute('data-finished',session?.status==='completed')
 }
 function drawCard(label,tie){
  ctx.fillStyle='#202125';ctx.fillRect(0,0,1080,540)
  ctx.textAlign='left';ctx.fillStyle='#c3fc80';ctx.font='bold 52px system-ui'
  ctx.fillText('SPIN',56,84)
  ctx.textAlign='right';ctx.font='bold 34px monospace'
  ctx.fillText(tie?'TIE':'WINNER',1024,80)
  ctx.fillRect(56,126,968,5)
  // A segmented wheel and a fixed pointer, independent of the entry count.
  ctx.save();ctx.translate(540,65)
  for(let i=0;i<12;i++){
   ctx.rotate(Math.PI/6)
   ctx.fillStyle=['#c3fc80','#77dcff','#ff8759','#ac93ff'][i%4]
   ctx.fillRect(-7,-39,14,21)
  }
  ctx.restore()
  for(let i=0;i<49;i++){
   ctx.fillStyle=i%6?'#606268':'#c3fc80'
   ctx.fillRect(56+i*20,511,5,i%6?8:17)
  }
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='white'
  const letters=Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(label),part=>part.segment)
  for(let size=156;size>=12;size-=4){
   ctx.font='800 '+size+'px system-ui'
   const lines=['']
   for(const letter of letters){
    if(ctx.measureText(lines.at(-1)+letter).width>958)lines.push('')
    lines[lines.length-1]+=letter
   }
   if(lines.length*size*1.25>340)continue
   lines.forEach((line,i)=>ctx.fillText(line,540,330+(i-(lines.length-1)/2)*size*1.25,960))
   ctx.textBaseline='alphabetic'
   return
  }
  throw Error('Label exceeds card')
 }
 button.setAttribute('aria-haspopup','dialog')
 button.setAttribute('aria-controls',sheet.id)
 button.addEventListener('click',event=>{
  event.stopImmediatePropagation()
  if(playing||transferring||session?.status!=='completed')return
  const tie=session.winner<0,label=tie?'It’s a tie':session.config.entries[session.winner]
  caption.value=tie?'Spin ended in a tie.':'Spin winner: '+label
  canvas.setAttribute('aria-label',caption.value)
  status.textContent=''
  canvas.hidden=byId('card-save').hidden=false
  try{drawCard(label,tie)}catch{canvas.hidden=byId('card-save').hidden=true;status.textContent='Card unavailable. Select the caption instead.'}
  byId('account-note').hidden=byId('record-keep').hidden=byId('record-ticket').hidden=!memberId
  byId('record-list').hidden=byId('member-draw').hidden
  button.focus({preventScroll:true});sheet.showModal();sheet.scrollTop=0
 },true)
 byId('exit-result').onclick=()=>sheet.close()
 byId('caption-copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(caption.value);status.textContent='Caption copied.'}
  catch{caption.focus();caption.select();status.textContent='Use Copy on the selected caption.'}
 }
 byId('card-save').onclick=()=>transfer(async()=>{
  try{
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
   if(!blob)throw Error()
   if(window!==window.top)await window.saveToHost('spin-result.png',blob)
   else{
    const a=document.createElement('a')
    a.download='spin-result.png';a.href=URL.createObjectURL(blob);a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
   }
   status.textContent='Check Downloads for spin-result.png.'
  }catch{status.textContent='Could not save the image. Try again or copy the caption.'}
 })
 for(const [id,target] of Object.entries({'record-save':saveLocal,'record-open':pick,'record-keep':byId('keep-draw'),'record-list':byId('browse-draws'),'record-ticket':shareResult})){
  byId(id).onclick=()=>{if(transferring)return;sheet.close();target.click()}
 }
 sheet.onclose=()=>{
  if(sheet.open)return
  ctx.clearRect(0,0,1080,540);canvas.removeAttribute('aria-label');caption.value='';status.textContent=''
 }
 addEventListener('pagehide',()=>sheet.close())
})()
