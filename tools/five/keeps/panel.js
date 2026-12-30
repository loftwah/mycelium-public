// Only a member's explicit selection adds a bookmark. No automatic history.
;(()=>{
 const make=(tag,parent,text,id)=>{
  const n=document.createElement(tag)
  if(id)n.id=id
  if(tag==='button')n.type='button'
  if(text)n.textContent=text
  parent.append(n)
  return n
 }
 const firstLabel=make('label',byId('member-draw'))
 const first=make('input',firstLabel,'','keep-next')
 first.type='checkbox'
 first.autocomplete='off'
 first.checked=false
 firstLabel.append('Add this draw to Kept draws as soon as it starts. Anyone using this account can reopen it without the ID.')
 firstLabel.style.cssText='display:grid;grid-template-columns:auto minmax(0,1fr);text-align:left'
 byId('member-choice').after(firstLabel)
 firstLabel.hidden=true
 optIn.addEventListener('change',()=>{
  first.checked=false
  firstLabel.hidden=!optIn.checked
 })
 first.onchange=()=>{
   if(pendingStart){
    first.checked=!!pendingStart.keepOnStart
    memberStatus.textContent='The draw may already have started. Retry with the original settings.'
   }
 }
 const keep=make('button',byId('saved-member'),'Keep draw','keep-draw')
 const withBoard=make('button',byId('saved-member'),'Keep draw + Share references','keep-board')
 const info=make('span',byId('saved-member'),'Anyone using this Oyster account can reopen these artwork references. No images are copied.','keep-board-info')
 withBoard.setAttribute('aria-describedby',info.id)
 const browse=make('button',byId('member-draw'),'Kept draws','browse-draws')
 lookup.after(browse)
 const dialog=make('dialog',document.body,'','draw-list')
 dialog.setAttribute('aria-labelledby','draw-list-title')
 const top=make('header',dialog)
 make('h2',top,'Kept draws','draw-list-title')
 const close=make('button',top,'Close')
 close.onclick=()=>dialog.close()
 make('p',dialog,'Anyone using this Oyster account can open these draws. Forget removes the shortcut. The ID still works until the draw expires.')
 const note=make('p',dialog,'','draw-list-status')
 note.setAttribute('role','status')
 const list=make('ol',dialog)
 const foot=make('footer',dialog)
 const back=make('button',foot,'Newer')
 const next=make('button',foot,'Older')
 make('style',document.head,`
 #station #keep-board{background:#ffbe86;color:#18191b;white-space:normal;min-height:44px}
 #station #keep-board-info{flex-basis:100%;line-height:1.45}
 #station #keep-draw{background:#bcf66e}
 #draw-list{box-sizing:border-box;width:min(94vw,560px);max-height:90dvh;overflow:auto;inset:0;margin:auto;padding:16px;border:1px solid #6d737f;border-radius:16px;background:#202228;color:#fafafa;font:500 15px/1.4 system-ui;text-align:left;overflow-wrap:anywhere}
 #draw-list::backdrop{background:#080a10bf}
 #draw-list header,#draw-list footer,#draw-list li{display:flex;align-items:center;gap:8px;justify-content:space-between}
 #draw-list header{position:sticky;top:-16px;padding:10px 0;background:#202228}
 #draw-list h2{font:bold 22px/1.15 system-ui;color:white;margin:0}
 #draw-list ol{padding:0;margin:12px 0;display:grid;gap:9px}
 #draw-list li{background:#101217;border-radius:10px;padding:6px;list-style:none}
 #draw-list button{min-height:44px;padding:8px 12px;background:#e3e6eb;color:#13151a;border:none;border-radius:7px;cursor:pointer;font:650 14px/1.3 system-ui}
 #draw-list button:focus-visible{outline:3px solid #82caff;outline-offset:2px}
 #draw-list button:disabled{opacity:.55}
 #draw-list [hidden]{display:none!important}
 #draw-list li button:first-child{display:block;white-space:normal;text-align:left;min-width:0;flex:1;background:transparent;color:white;overflow-wrap:anywhere}
 #draw-list li button:last-child{background:#30333a;color:#ffc49c}
 #draw-list strong,#draw-list span{display:block}
 #draw-list strong{font:700 16px/1.3 system-ui;margin:5px 0}
 #draw-list small{font:700 12px/1.4 ui-monospace,monospace;color:#bcf66e}
 #draw-list span,#draw-list p{font:500 14px/1.45 system-ui;color:#d7dae2;margin:5px 0}
 #draw-list li small{display:block}
 @media(max-width:480px){#draw-list li{display:grid;grid-template-columns:minmax(0,1fr)}#draw-list li button:last-child{justify-self:end;margin:0 6px 4px}}
 #draw-list #draw-list-status{color:#bcf66e}
 `)
 let positions=[],older,request=0,busy=false
 syncBookmarks=active=>{
  firstLabel.hidden=active||!optIn.checked
  first.disabled=playing||transferring||active
  if(firstLabel.hidden)first.checked=false
  keep.disabled=playing||transferring||!memberId
  withBoard.hidden=info.hidden=!(memberId&&session?.id===memberId&&checkpointBoard?.())
  withBoard.disabled=keep.disabled
  browse.hidden=active
  browse.disabled=playing||transferring||active
 }
 syncBookmarks(session?.status==='open')
 keep.onclick=()=>bookmark(false)
 withBoard.onclick=()=>bookmark(true)
 const bookmark=include=>transfer(async()=>{
  if(!memberId||memberId!==session?.id)return
  try{
   const board=include&&checkpointBoard()
   if(include&&!board)throw Error('Reopen the matching Share board before keeping its references.')
   await oyster('bookmarkDraw',{id:memberId,keep:true,...(board?{board:JSON.stringify(board)}:{})})
   if(board){memberStatus.textContent='Draw and Share references kept. Open Kept draws to see them together.';return}
   memberStatus.textContent='Kept in this Oyster account until '+new Date(session.expiresAt).toLocaleDateString()+'.'
  }catch(e){memberStatus.textContent=e.message}
 })
 function lock(value){
  busy=value
  for(const btn of dialog.querySelectorAll('button'))if(btn!==close)btn.disabled=value
 }
 async function display(stack,message=''){
  const token=++request
  lock(true)
  note.textContent='Opening kept draws…'
  try{
   const before=stack.at(-1)
   const reply=await oyster('keptDraws',before?{before}:{})
   if(!dialog.open||token!==request)return
   if(!reply.items.length&&stack.length)return display(stack.slice(0,-1),message)
   positions=stack
   older=reply.before
   list.replaceChildren()
   for(const item of reply.items){
    const row=make('li',list)
    const link=make('button',row)
    const remove=make('button',row,'Forget')
    const mode=item.slots?'SLOTS':'WHEEL'
    const state=item.status==='completed'?'Result · '+item.result:item.status==='open'?'In progress':'Abandoned'
    make('small',link,mode+' / '+spinModeLabel(item.bestOf))
    if(item.board)make('span',link,'Share references')
    make('strong',link,item.question)
    make('span',link,state+' · '+item.count+(item.count===1?' turn':' turns'))
    make('span',link,'Until '+new Date(item.until).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})+' · '+item.id.slice(0,8))
    remove.setAttribute('aria-label','Forget '+item.question+' '+item.id.slice(0,8))
    link.onclick=()=>{
     if(busy||session?.status==='open')return
     dialog.close()
     lookupId.value=item.id
     openMember(item.board?JSON.parse(item.board):undefined)
    }
    remove.onclick=async()=>{
     if(busy)return
     const revision=request
     lock(true)
     try{
      await oyster('bookmarkDraw',{id:item.id,keep:false})
      if(revision!==request)return
      memberStatus.textContent='Shortcut removed. The draw ID still works until expiry.'
      await display(positions,'Shortcut removed.')
     }catch(e){if(revision===request){note.textContent=e.message;lock(false)}}
    }
   }
   back.hidden=!positions.length
   next.hidden=!older
   note.textContent=[message,reply.items.length?'Page '+(positions.length+1)+' · Select a draw to open it.':'No kept draws. Save a draw in Oyster and choose Keep draw.'].filter(Boolean).join(' ')
   close.focus()
   dialog.scrollTop=0
  }catch(e){if(token===request)note.textContent=e.message}
  finally{if(token===request)lock(false)}
 }
 back.onclick=()=>display(positions.slice(0,-1))
 next.onclick=()=>display([...positions,older])
 browse.onclick=()=>{
  if(playing||transferring||session?.status==='open')return
  back.hidden=next.hidden=true
  dialog.showModal()
  display([])
 }
 dialog.onclose=()=>{if(dialog.open)return;request++;list.replaceChildren();note.textContent='';lock(false)}
 addEventListener('pagehide',()=>dialog.close())
})()
