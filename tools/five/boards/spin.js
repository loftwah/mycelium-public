function resetStage(){
    // Return a closed result to the original, editable setup without navigating.
    if(session){
      session=undefined
      memberId=owner=example=''
      delete panel.dataset.state
      panel.removeAttribute('data-celebrate')
      setup.hidden=false
      get('spin-now').hidden=false
      get('edit-choices').hidden=false
      for(const key of ['edit-copy','spin-again','stage-replay','session','next-game','draw','auto','finish','abandon','waiting','nearby','playback','trip-stop'])get(key).hidden=true
      root.removeAttribute('data-session-links')
      bestOf.disabled=false
      get('verification-warning').textContent=''
    }
    optIn.checked=false
    memberStatus.textContent=''
    foldLookup()
    hint.textContent=localMessage
    syncTransfer()
    showError('')
    show.clear()
    challenge=undefined
    spark.reset()
    game=initialMatch()
    displayLabels()
}

;(() => {
  // This adapter runs inside Spin's mount(). Only the archive resolver reads file data.
  const station = byId('station')
  const node = (parent, tag, text, id) => {
    const el = document.createElement(tag)
    if (id) el.id = id
    if (text) el.textContent = text
    if (tag === 'button') el.type = 'button'
    parent.append(el)
    return el
  }
  const open = node(station, 'button', 'Open Share board', 'open-board')
  const file = node(station, 'input', '', 'board-file')
  file.type = 'file'
  file.accept = '.json,application/json'
  file.hidden = true
  file.setAttribute('aria-label','Share board file')
  const status = node(station, 'span', '', 'board-status')
  status.setAttribute('role','status')
  hint.before(open,file,status)
  const review = node(document.body, 'dialog', '', 'board-review')
  review.setAttribute('aria-labelledby','board-heading')
  const label = node(review, 'small')
  const heading = node(review, 'h2', '', 'board-heading')
  heading.tabIndex=-1
  const list = node(review, 'ol', '', 'board-choices')
  const lengthLabel = node(review,'label','Rounds','board-length')
  const rounds = node(lengthLabel,'select','','board-rounds')
  rounds.append(...Array.from(bestOf.children,option=>option.cloneNode(true)))
  const summary = node(review, 'p', '', 'board-summary')
  const actions = node(review,'div')
  const cancel = node(actions, 'button', 'Cancel', 'board-cancel')
  const use = node(actions, 'button', '', 'board-apply')
  const winner = document.createElement('section')
  winner.id = 'board-winner'
  winner.hidden = true
  winner.setAttribute('aria-label','Selected artwork')
  panel.after(winner)
  node(document.head, 'style', `
    .spin-artwork div a{min-width:0}
    .spin-artwork div a small{padding:6px 5px 25px;overflow-wrap:anywhere;line-height:1.2;font-size:12px}
    .spin-artwork a:focus-visible{outline:3px solid white;outline-offset:3px}
    #station #open-board{background:#baf764;color:#191c21}
    #board-status{overflow-wrap:anywhere;color:#d0fa9a}
    #board-status:empty{display:none}
    #board-review,#board-winner{font:500 15px/1.45 system-ui,sans-serif;color:#f5f8fa;background:#1d2026;border:1px solid #565d67;border-radius:15px;box-sizing:border-box;overflow-wrap:anywhere;text-align:left}
    #board-review{margin:auto;inset:0;max-height:91dvh;overflow:auto;padding:18px;width:min(94vw,550px)}
    #board-review::backdrop{background:#0d1018b8}
    #board-review h2,#board-winner h2{font:700 22px/1.2 system-ui;color:white;margin:6px 0 12px}
    #board-review small,#board-winner small{font:700 12px/1.4 ui-monospace,monospace;color:#baf764;letter-spacing:1.4px}
    #board-choices{list-style:none;display:grid;padding:0;gap:7px;margin:12px 0}
    #board-choices li{display:block;padding:10px 12px;background:#12151b;border-radius:8px;border-left:3px solid #ff9660}
    #board-choices li span,#board-winner span{display:block;color:#cfdae7;margin:4px 0 0}
    #board-review details,#board-winner details{margin:0;padding:0;font:400 13px/1.45 system-ui;color:#c9d1dc}
    #board-review summary,#board-winner summary{font-weight:650;padding:8px 0;min-height:36px;margin:0;color:#eef1f6;cursor:pointer}
    #board-length{display:flex;align-items:center;justify-content:space-between;gap:10px;font:650 14px system-ui;color:#fff}
    #board-rounds{font:600 16px system-ui;min-height:44px;padding:6px 12px;max-width:72%;background:#11151a;color:white;border:1px solid #717781;border-radius:7px}
    #board-summary{color:#f3f6fb;margin:10px 0 16px}
    #board-review>div{display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap}
    #board-review button{font:700 14px system-ui;min-height:44px;padding:8px 14px;border-radius:7px;border:none;background:#e4e7ec;color:#171a20;box-shadow:inset 0 -3px #0002;cursor:pointer}
    #board-review #board-apply{background:#baf764}
    #board-review :focus-visible:not(h2),#board-winner :focus-visible{outline:3px solid #a4dbff;outline-offset:2px}
    #board-winner{padding:15px;margin:0;width:100%;min-width:0;grid-column:1/-1}
    #board-winner[hidden],#board-review [hidden]{display:none!important}
  `)
  let pending, applied, previousWinner
  // Reuse the original Spin renderer for preview, winning link and shared URLs.
  // Create these controls only for a resolved board, never from entry text.
  function applyArtwork(value) {
    board?.remove()
    board=null
    boardLabels=[]
    applied=value
    if(!value)return
    const ids=value.pieces.map(piece=>piece.id)
    const result=window.makeMaestroBoard(ids,slots)
    const nearby=get('nearby')
    const scopes=nearby.getAttributeNames().filter(key=>key.startsWith('data-astro-cid-'))
    const link=(parent,text,url)=>{
      const a=node(parent,'a',text)
      a.href=url
      a.target='_blank'
      a.rel='noopener noreferrer'
      return a
    }
    board=document.createElement('nav')
    board.className='spin-artwork'
    board.setAttribute('aria-label','Artwork choices')
    boardLabels=result.entries
    board.dataset.boardChoices=JSON.stringify(boardLabels)
    board.dataset.boardIds=ids.join(',')
    link(board,'Compare artwork ↗',result.url)
    const row=node(board,'div')
    for(const [i,piece] of result.pieces.entries()){
      const a=link(row,'','https://composer.loftwah.com/share/artwork/'+piece.id)
      a.dataset.boardPiece=''
      a.title=piece.title
      a.setAttribute('aria-label','Open artwork '+(i+1)+', '+piece.title)
      const picture=value.images?.get(piece.id)
      if(picture||window.boardThumbs.has(piece.id)){
        const img=node(a,'img')
        img.width=90
        img.height=62
        img.alt=piece.alt
        img.src=picture||'./board-thumbs/'+piece.id+'.webp'
      }else{
        node(a,'small',piece.title)
      }
      node(a,'span',String(i+1))
    }
    const selected=link(board,'Open winning artwork ↗',result.url)
    selected.dataset.pickedPiece=''
    selected.hidden=true
    for(const el of [board,...board.querySelectorAll('*')]){
      for(const key of scopes)el.setAttribute(key,'')
    }
    nearby.parentElement.after(board)
    showChoices(boardLabels)
  }
  function info(parent,piece) {
    node(parent,'span',piece.credit)
    const details=node(parent,'details')
    node(details,'summary','Artwork details')
    node(details,'span',piece.alt)
    node(details,'span','Archive ID · '+piece.id)
    node(details,'span','Revision · '+piece.revision)
    node(details,'span','Record · '+piece.record)
  }
  const usable=()=>{
    let reason=''
    if (playing || transferring || gesture || modal.open || shareDialog.open || setup.inert) reason='Wait for the current action to finish.'
    else if (session?.status==='open') reason='Finish or abandon this series before opening a board.'
    else if (!session && arcade() && (game.pulls || spark.active)) reason='Finish the current game before opening a board.'
    else if (!wheelEditor || currentId || example) reason='Open a fresh wheel to use this board.'
    else if (typeof window.resolveMaestroBoard!=='function') reason='This build could not load the Share archive.'
    if (reason) status.textContent=reason
    return !reason
  }
  const matches=(config,expected)=>config?.question===expected?.question&&
    config.entries.length===expected.entries.length&&config.entries.every((entry,i)=>entry===expected.entries[i])
  const updateWinner=()=>{
    const piece=applied&&session?.status==='completed'&&session.winner>=0&&
      matches(session.config,applied)&&applied.pieces[session.winner]
    if (piece===previousWinner)return
    previousWinner=piece
    winner.hidden=!piece
    winner.replaceChildren()
    delete winner.dataset.artworkId
    if(piece){
      winner.dataset.artworkId=piece.id
      node(winner,'small','SHARE / ARCHIVE MATCH')
      node(winner,'h2',piece.title)
      info(winner,piece)
      status.textContent='Selected artwork · '+piece.title+' · '+piece.credit
    }else if(applied){
      status.textContent=session?.status==='open'&&matches(session.config,applied)
        ? 'Share references active · '+applied.pieces.length+' artworks' : ''
    }
  }
  // Labels can collide even across different posters. Never infer identity
  // from the titles of a restored file, member draw or library wheel.
  let previousEdit, previousBoard
  detachBoard=()=>{
    previousEdit=previousBoard=undefined
    applyArtwork()
    updateWinner()
    status.textContent=''
  }
  // Use the same strict archive check as a file import. Labels alone never
  // select a record. Credits and descriptions always come from this release.
  checkpointBoard=(local=false)=>{
    if(!applied||!session||!matches(session.config,applied))return
    const refs=window.makeMaestroBoard(applied.pieces.map(piece=>piece.id),slots).file
    // Member bookmarks keep references only. Carry pictures inside local saves.
    if(!local||!applied.images)return refs
    const pictures=applied.pieces.map(({id})=>applied.images.get(id)?.split(',')[1]??null)
    return {...refs,format:'maestro.artwork-board/2',pictures}
  }
  restoreBoard=async saved=>{
    detachBoard()
    if(saved.board===undefined)return
    try{
      const board=saved.board?.format==='maestro.artwork-board/2'
        ?await window.readBoardFile(new Blob([JSON.stringify(saved.board)]))
        :window.resolveMaestroBoard(saved.board)
      if(board.slots!==saved.slots||!matches(saved.session.config,board))throw Error()
      applyArtwork({...saved.session.config,pieces:board.pieces,images:board.images})
      status.textContent='Share board restored · '+board.pieces.length+' artworks'
    }catch{
      status.textContent='Series restored. Artwork details could not be matched to this archive.'
    }
  }
  get('undo-wheel')?.addEventListener('board-replace',event=>{
    previousEdit=event.detail
    previousBoard=applied
    applyArtwork()
    updateWinner()
    status.textContent=''
  })
  get('undo-wheel')?.addEventListener('board-restore',event=>{
    const prior=event.detail===previousEdit&&previousBoard
    detachBoard()
    if(prior&&!session&&matches(draftConfig(),prior)){
      applyArtwork(prior)
      status.textContent='Previous Share board restored.'
    }
  })
  // Result state also changes on replay, resume and file import.
  const observer=new MutationObserver(updateWinner)
  observer.observe(panel,{attributes:true,attributeFilter:['data-state']})
  observer.observe(get('series'),{childList:true})
  open.onclick=()=>{if(usable())file.click()}
  file.onchange=async()=>{
    const input=file.files[0]
    file.value=''
    if(!input||review.open||!usable())return
    const original=session
    let resolved
    await transfer(async()=>{
      try{
        resolved=await window.readBoardFile(input)
      }catch{
        status.textContent='Board unavailable. Check the choices in Share and export a new board from this archive.'
      }
    })
    if(!resolved||!usable()||session!==original)return
    const {pieces,entries,question:prompt,slots:reels}=resolved
    const single=pieces.length===1
    const config=single?null:validateSpinConfig({question:prompt,entries,bestOf:1})
    if(!pieces.length||pieces.length!==entries.length||(!single&&!config)){
      status.textContent='These choices cannot be used in Spin. Review the board in Share.'
      return
    }
    list.replaceChildren()
    for (const [index,piece] of pieces.entries()){
      const row=node(list,'li')
      node(row,'strong',entries[index])
      if(entries[index]!==String(index+1)+'. '+piece.title)node(row,'span',piece.title)
      info(row,piece)
    }
    rounds.value='1'
    lengthLabel.hidden=single
    pending={pieces,config,reels,original,images:resolved.images}
    status.textContent=''
    heading.textContent=prompt
    label.textContent='SHARE / '+(reels?'SLOTS':'WHEEL')+' · '+pieces.length+(single?' CHOICE':' CHOICES')
    summary.textContent=single?'Spin needs at least two choices. Add another artwork in Share.':
      (session?'Save the finished result or keep its ID before replacing it. ':'This replaces the current choices. ')+
      'You can edit them before spinning. Saving to Oyster stays off unless you choose it again.'
    use.textContent=reels?'Use in Slots':'Use on wheel'
    use.hidden=single
    cancel.textContent=single?'Close':'Cancel'
    review.showModal()
    review.scrollTop=0
    heading.focus({preventScroll:true})
    review.scrollTop=0
  }
  cancel.onclick=()=>review.close()
  review.onclose=()=>{pending=undefined;list.replaceChildren()}
  use.onclick=()=>{
    if(!review.open||!pending?.config||pending.original!==session||!usable()){review.close();return}
    const {pieces,reels,images}=pending
    const config=validateSpinConfig({...pending.config,bestOf:Number(rounds.value)})
    if(!config)return
    const launcher=get('browse-wheels')
    if(!launcher){review.close();status.textContent='Open a fresh wheel to use this board.';return}
    resetStage()
    quick=reels
    sparkMode=false
    slots=reels
    displayLabels()
    launcher.dispatchEvent(new CustomEvent('wheelmix',{detail:config}))
    review.close()
    if(!matches(draftConfig(),config)){
      applyArtwork();updateWinner()
      status.textContent='Spin could not apply this board. Check the current choices.'
      return
    }
    applyArtwork({...config,pieces,images})
    updateWinner()
    status.textContent='Board loaded. '+spinModeLabel(config.bestOf)+' · Review or edit the choices before spinning.'
    get('spin-now').focus()
  }
})()
