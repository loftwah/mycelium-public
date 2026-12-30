// Adapt Maestro's renderer and dialog without minting a public result URL.
// A private result carries a display mode and the public draw commitment.
function change(source, before, after, count = 1) {
  if (source.split(before).length !== count + 1)
    throw Error("Review Maestro result adapter: " + before);
  return source.replaceAll(before, () => after);
}
exports.html = (s) => {
  s = change(
    s,
    "<dialog data-share-dialog ",
    '<dialog id="spin-share-dialog" data-share-dialog ',
  );
  // The embedded page is an opaque origin. Following a download link
  // navigates the app frame instead of asking Oyster to save the JPEG.
  const anchor = s.match(/<a data-pack-save download[^>]*>.*?<\/a>/s)?.[0];
  if (!anchor) throw Error("Review Maestro invitation save button");
  s = change(
    s,
    anchor,
    anchor
      .replace(
        "<a data-pack-save download",
        '<button type="button" data-pack-save',
      )
      .replace("</a>", "</button>"),
  );
  s = change(
    s,
    "Lock choices and get a draw link",
    "Lock choices before drawing",
  );
  return change(
    s,
    "Lock these choices before you spin. Everyone with the link can see the same draw for 30 days.",
    "You can compare the draw code with the finished record. Live draw links are unavailable here.",
  );
};
exports.sheet = (s) => {
  s = change(
    s,
    "button.toggleAttribute('data-finished',session?.status==='completed')",
    "button.toggleAttribute('data-finished',session?.status==='completed'||session?.status==='abandoned')",
  );
  s = change(
    s,
    "else button.setAttribute('aria-controls',sheet.id)",
    "else button.setAttribute('aria-controls',session.status==='abandoned'?get('share-dialog').id:sheet.id)",
  );
  s = change(
    s,
    "if(playing||transferring||session?.status!=='completed')return",
    `if(playing||transferring)return
    if(session?.status==='abandoned'){
      button.focus({preventScroll:true})
      sharing.open({session,link:{slots,code:session.commitment},isDraft:false,
        question:session.config.question,entries:session.config.entries})
      return
    }
    if(session?.status!=='completed')return`,
  );
  s = change(
    s,
    "<section><small>02 &nbsp; KEEP OR REVISIT</small>",
    `<section><small>02 &nbsp; FULL RESULT</small>
 <p>Posters and videos can show the question and every choice. The QR contains the draw code for checking the record.</p>
 <div><button type="button" id="full-media" aria-haspopup="dialog">Posters, video and captions</button></div>
 </section>
 <section><small>03 &nbsp; KEEP OR REVISIT</small>`,
  );
  return change(
    s,
    "byId('exit-result').onclick",
    `byId('full-media').onclick=()=>{
   if(!sheet.open||playing||transferring||session?.status!=='completed')return
   sheet.close()
   button.focus({preventScroll:true})
   sharing.open({session,link:{slots,code:session.commitment},isDraft:false,
     question:session.config.question,entries:session.config.entries})
 }
 byId('exit-result').onclick`,
  );
};
exports.renderer = (s) => {
  s = change(
    s,
    "logo.src = spinBrandFiles.mark;",
    "logo.crossOrigin='anonymous';logo.src = '.'+spinBrandFiles.mark;",
  );
  s = change(
    s,
    "const slots = new URL(link).searchParams.get('display') === 'slots';",
    "const slots = link.slots;",
    2,
  );
  s = change(
    s,
    "const qr = replayQr(link);",
    "const qr = spinQr(link.code, 4);",
    2,
  );
  s = change(s, "'See the spin'", "'Draw code'");
  return change(s, "'spin.loftwah.com'", "'Scan to compare'");
};
exports.dialog = (s) => {
  s = change(
    s,
    "const slots = new URL(link).searchParams.get('display') === 'slots';",
    `const slots = !isDraft ? link.slots : new URL(link).searchParams.get('display') === 'slots';
    get('discord').hidden=!isDraft;
    get('copy-link').hidden=!isDraft;
    get('copy-link').disabled=!isDraft;
    get('share-caption').value='';
    alt='';
    if(!isDraft){
      for(const name of ['facebook','x']){
        get(name).hidden=true;
        get(name).removeAttribute('href');
      }
      get('discord').onclick=null;
    }`,
  );
  s = change(
    s,
    "get('native-share').hidden = typeof navigator.share !== 'function';",
    "get('native-share').hidden = !isDraft || typeof navigator.share !== 'function';",
  );
  s = change(s, "url.value = link;", "url.value = isDraft ? link : '';");
  s = change(
    s,
    "'Friends can return to this link to see each recorded result.'",
    "'This draw stopped without a winner. The record includes every choice, the seed and any recorded spins. Send the file to someone who can open it in Spin. The QR only shows the draw code.'",
  );
  s = change(
    s,
    "'Scan to see this draw.'",
    "'Scan to compare the draw code with the saved record.'",
  );
  s = change(
    s,
    "'Can’t make a QR code for this link. Copy the link to send all the choices.'",
    "current.isDraft ? 'Can’t make a QR code for this link. Copy the link to send all the choices.' : 'Couldn’t make the QR code. Download the draw record instead.'",
  );
  s = change(s, "const pack=lookupPack(", "const pack=isDraft && lookupPack(");
  s = change(
    s,
    "    get('facebook').hidden=Boolean",
    "    if(isDraft){\n    get('facebook').hidden=Boolean",
  );
  s = change(
    s,
    "    get('story').onclick=async()=>{",
    "    }\n    get('story').onclick=async()=>{",
  );
  s = change(s, "spin-${session.id.slice(0, 8)}-", "spin-", 2);
  s = change(s, "`spin-${session.id}.json`", "'spin-draw-record.json'");
  s = change(s, "\\nSee the spin\n${link}", "");
  s = change(
    s,
    "spinQr(current.link)",
    "spinQr(current.isDraft ? current.link : current.link.code)",
  );
  s = change(
    s,
    "'Scan to replay the result.'",
    "'Scan to compare the draw code with the saved record.'",
  );
  s = change(
    s,
    "'QR code for this Spin link'",
    "current.isDraft ? 'QR code for this Spin link' : 'QR code for this draw code'",
  );
  s = change(
    s,
    "    active = undefined;\n    images.clear();",
    `    active = undefined;
    get('share-caption').value='';
    alt='';
    url.value='';
    code.replaceChildren();
    images.clear();`,
  );
  // Recording outlasts the gesture that started it. Keep the file available
  // for an explicit download, and discard late recordings after dismissal.
  s = change(
    s,
    "  function configure(data) {",
    `  const makeVideo=get('replay-video')
  const saveVideo=document.createElement('button')
  saveVideo.type='button'
  saveVideo.dataset.saveReplay=''
  saveVideo.hidden=true
  saveVideo.textContent='Save video'
  makeVideo.after(saveVideo)
  let preparedVideo
  let generation=0
  function resetVideo(){
    generation++
    preparedStory=undefined
    get('pack-save').onclick=null
    for(const button of [get('pack-save'),get('story'),get('receipt'),get('abandoned-receipt'),get('save-qr'),saveVideo])button.disabled=false
    preparedVideo=undefined
    makeVideo.textContent='Prepare video'
    saveVideo.hidden=true
  }
  saveVideo.onclick=()=>{
    if(!preparedVideo||!dialog.open)return
    const video=preparedVideo
    void save(saveVideo,feedback,()=>video.blob,'spin-replay.'+video.extension,
      'Check Downloads for your video.',()=>video===preparedVideo)
  }
  function configure(data) {
    resetVideo()`,
  );
  s = change(
    s,
    "    const report = message => { if (dialog.open && current.session === session)",
    "    const request=generation;\n    const report = message => { if (request===generation && dialog.open && current.session === session)",
  );
  s = change(
    s,
    "      download(video.blob, `spin-replay.${video.extension}`);\n      report('Check Downloads for your video.');",
    `      if(request!==generation||!dialog.open||current.session!==session)return
      preparedVideo=video
      saveVideo.hidden=false
      makeVideo.textContent='Make again'
      saveVideo.focus()
      report('Video ready. Choose Save video to download it.')`,
  );
  s = change(
    s,
    "    active = undefined;\n    get('share-caption')",
    "    resetVideo();\n    active = undefined;\n    get('share-caption')",
  );
  s = change(
    s,
    "    if (content.parentElement !== dialog) return;",
    "    if (dialog.open || content.parentElement !== dialog) return;",
  );
  s = change(
    s,
    "  function download(blob, name) {\n    const href = URL.createObjectURL(blob);\n    const link = document.createElement('a');\n    link.href = href;\n    link.download = name;\n    link.click();\n    setTimeout(() => URL.revokeObjectURL(href), 1000);\n  }",
    `  let preparedStory
  const saves=new WeakMap()
  async function save(button,output,make,name,success,valid=()=>true){
    const request=generation
    if(saves.get(button)===request)return
    saves.set(button,request)
    button.disabled=true
    const live=()=>request===generation&&dialog.open&&valid()
    const pending='Preparing '+name+'…'
    output.textContent=pending
    let message=success
    try {
      const story=button===get('story')
      const started=performance.now()
      const file=story&&preparedStory ? preparedStory : await make()
      if(!live())return
      if(!file)throw Error()
      if(story){
        preparedStory=file
        if(performance.now()-started>3000){
          message='Story ready. Choose Story again to save it.'
          return
        }
      }
      await window.saveToHost(name,file)
    } catch(error) {
      message=button===get('story')&&preparedStory?'Save unconfirmed. Check your files or choose Story again to retry.':
        error?.message==='Export declined'?'Save cancelled. Try again when ready.':'Couldn’t confirm the save. Check your files before trying again.'
    } finally {
      if(live()&&output.textContent===pending)output.textContent=message
      if(saves.get(button)===request){
        saves.delete(button)
        if(button!==saveImage||valid())button.disabled=false
      }
    }
  }`,
  );
  s = change(
    s,
    "  get('save-qr').addEventListener('click', () => {\n    code.querySelector('canvas')?.toBlob(blob => {\n      if (blob) download(blob, 'spin-qr.png');\n      else feedback.textContent = 'Couldn’t save the code. Copy the link instead.';\n    });\n  });",
    `  get('save-qr').addEventListener('click',event=>{
    const canvas=code.querySelector('canvas')
    if(canvas)void save(event.currentTarget,feedback,()=>new Promise(resolve=>canvas.toBlob(resolve)),
      'spin-qr.png','Check Downloads for spin-qr.png.',()=>code.contains(canvas))
  })`,
  );
  s = change(
    s,
    "      button.disabled=true;\n      try{\n        const canvas=completed ? await renderSpinPoster(session,link,'story') : await inviteStory(invite?art:null,link,question,data.entries);\n        download(await encodeSpinPng(canvas),'spin-story.png');\n        feedback.textContent='Check Downloads for spin-story.png, then share it in Instagram.';\n      }catch{feedback.textContent='Couldn’t save the Story. Try copying the link.';}\n      finally{button.disabled=false;}",
    `      await save(button,feedback,async()=>{
        const poster=completed&&images.get('story')?.file
        if(poster)return poster
        const canvas=completed ? await renderSpinPoster(session,link,'story') : await inviteStory(invite?art:null,link,question,data.entries)
        return encodeSpinPng(canvas)
      },'spin-story.png','Check Downloads for spin-story.png, then share it in Instagram.')`,
  );
  s = change(
    s,
    "    download(active.file, active.file.name);\n    imageFeedback.textContent = `Check Downloads for your ${active.format.name} PNG.`;\n  });\n  const saveReceipt = () => {\n    const { session } = current;\n    download(new Blob([JSON.stringify(session, null, 2)], { type: 'application/json' }), 'spin-draw-record.json');\n    feedback.textContent = 'Check Downloads for your draw record.';\n  };",
    `    const selection=active
    void save(saveImage,imageFeedback,()=>selection.file,selection.file.name,
      'Check Downloads for your '+selection.format.name+' PNG.',()=>selection===active)
  })
  const saveReceipt = event => {
    const {session}=current
    void save(event.currentTarget,feedback,()=>new Blob([JSON.stringify(session,null,2)],{type:'application/json'}),
      'spin-draw-record.json','Check Downloads for your draw record.')
  }`,
  );
  s = change(
    s,
    "      get('pack-save').href = art.src;",
    `      const cover=get('pack-save')
      const src=art.src
      const filename=new URL(src).pathname.split('/').pop()
      cover.onclick=()=>save(cover,feedback,async()=>{
        const response=await fetch(src,{credentials:'omit',redirect:'error'})
        if(!response.ok||response.headers.get('content-type')?.split(';')[0]!=='image/jpeg')throw Error()
        const blob=await response.blob()
        if(!blob.size)throw Error()
        return blob
      },filename,'Check Downloads for '+filename+'.',()=>art.src===src&&!art.hidden)`,
  );
  return s;
};
exports.lock = (s) =>
  change(
    s,
    `      openShare();
      get('copy-link').focus();`,
    `      get('share-dialog').close();
      hint.textContent='Choices locked. Check the draw code before drawing.';`,
  );
