const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const read = (name) => readFileSync(join(__dirname, name), "utf8");
function patch(s, key, value) {
  if (s.split(key).length !== 2) throw Error("Review paired build hook " + key);
  return s.replace(key, () => value);
}
exports.gallery = (s) => {
  const archive = require("./social-archive.cjs");
  const available = archive.available(
    process.env.MAESTRO_INVITATIONS || process.env.APP_COMPOSER,
  );
  s = patch(
    s,
    "  window.mountArtworkDetail(x);mountFeedback(review,x,expandFeedback);",
    "  window.mountArtworkDetail(x);mountSavedAssessment(review,x);mountArtworkLinks(review,x);mountFeedback(review,x,expandFeedback);",
  );
  s = patch(
    s,
    " function open(x,expandFeedback=false){",
    " const savedAssessments=" +
      JSON.stringify(JSON.parse(read("assessments.json"))) +
      ";\n" +
      read("assessment.js") +
      "\nconst spinArchiveAvailable=" +
      available +
      ";\n" +
      read("artwork-links.js") +
      "\n function open(x,expandFeedback=false){",
  );
  // A member's upload must not replace Maestro's opening gallery for everyone.
  s = patch(
    s,
    "    if(liveRows.length&&scope.value==='thumb'&&!shelf&&!q.value)switchScope('live')",
    "",
  );
  s = patch(
    s,
    "grid.before(emptyGallery);",
    "grid.before(emptyGallery);\n" + read("gallery-layout.js"),
  );
  s = patch(s, "nav.prepend(panel)", "pager.after(panel)");
  s = patch(
    s,
    "  renderFacets(page, filters);",
    "  showFilterCount(filters);\n  renderFacets(page, filters);",
  );
  for (const turn of [
    "stack.push(after);after=page.nextAfter",
    "after=stack.pop()||''",
  ]) {
    s = patch(s, turn + ";render()}", turn + ";render();showResults()}");
  }
  s = patch(
    s,
    "dlg.addEventListener('close',cleanup)",
    "dlg.addEventListener('close',()=>{if(!dlg.open)cleanup()})",
  );
  s = patch(
    s,
    "  function closeReview(){",
    `  const reviewChecks = new Set()
  function closeReview(){
   for(const check of reviewChecks)check.abort()
   reviewChecks.clear()
   save.inert=pick.inert=withdraw.inert=false`,
  );
  s = patch(
    s,
    "   const block=(text='Image unavailable. Refresh the library.',error)=>{",
    read("revalidate.js") +
      "\n   const block=(text='Image unavailable. Refresh the library.',error)=>{",
  );
  s = patch(
    s,
    "    img.removeAttribute('src');img.hidden=true",
    `    stopChecking()
    if(urls.delete(img.src))URL.revokeObjectURL(img.src)
    img.removeAttribute('src');img.hidden=true`,
  );
  s = patch(
    s,
    "    if([404,410].includes(error?.status)&&same(x,items.get(x.assetId)))remove(x.assetId)",
    "    retireMissing(x,error)",
  );
  s = patch(
    s,
    "  async function checked(x){",
    `
  function retireMissing(x,error){
    if(![404,410].includes(error?.status)||!same(x,items.get(x.assetId)))return false
    remove(x.assetId)
    if(error.status===410)withdrawn.add(x.assetId)
    find('see-library').textContent='Live library ('+liveRows.length+')'
    return true
  }
  async function checkChoice(x){
    if(busy)return false
    lock(true)
    try{await checked(x);return true}
    catch(error){
      const gone=retireMissing(x,error)
      if(gone)render()
      output.textContent=gone?'This artwork is no longer available.':'This item could not be checked. Refresh the library.'
      return false
    }finally{lock(false)}
  }
  async function checked(x){`,
  );
  s = patch(
    s,
    "withdrawn,isLive,checked,",
    "withdrawn,isLive,checked,checkChoice,",
  );
  s = patch(
    s,
    `   lock(true)
   try{await live.checked(x)}
   catch{output.textContent='This item could not be checked. Refresh the library.';return}
   finally{lock(false)}`,
    "   if(!await live.checkChoice(x))return",
  );
  s = patch(
    s,
    " compare.onclick=()=>{\n  if(pair.has(x.assetId))",
    ` compare.onclick=async()=>{
  if(x.live&&!pair.has(x.assetId)&&!await live.checkChoice(x))return
  if(pair.has(x.assetId))`,
  );
  s = patch(
    s,
    "    if(multiple)return\n    save.disabled=pick.disabled=false",
    `    readyToShow=true
    if(checkNumber||document.hidden)void recheck()
    if(multiple)return
    save.disabled=pick.disabled=false`,
  );
  s = patch(
    s,
    "     catch{block()}",
    "     catch(error){block(undefined,error)}",
  );
  s = require("./gallery-stage.cjs")(s, patch, read);
  return patch(
    s,
    "Promise.all([live.ready(),refreshArchive(),readTeam()]).then(readView)",
    "window.shareArchiveReady=Promise.all([live.ready(),refreshArchive(),readTeam()]).then(readView)",
  );
};
exports.share = (s) => {
  // A close event can be delivered after the next share has opened.
  s = patch(
    s,
    "panel.onclose = () => {",
    "panel.onclose = () => { if(panel.open)return;",
  );
  s = patch(
    s,
    "if (panel.open || working) return;",
    'if (panel.open || working) return; get("link").value="";',
  );
  s = patch(
    s,
    "  launcher.onclick = () => {",
    "  window.shareArchiveReady?.then(()=>{\n" +
      read("recipient.js") +
      "\n" +
      read("reopen.js") +
      "\n});\n  launcher.onclick = () => {",
  );
  s = patch(
    s,
    '<p id="board-hint">',
    '<div id="board-routes" hidden><div class="bd-keys"><button id="board-open-wheel">Open wheel in Spin</button><button id="board-open-slots">Open slots in Spin</button></div></div><p id="board-hint">',
  );
  s = patch(
    s,
    'get("wheel").disabled =',
    'get("open-wheel").disabled = get("open-slots").disabled = get("wheel").disabled =',
  );
  s = patch(
    s,
    "Save this order as a file, then open it in Spin.",
    "Keep the order shown here when opening or saving this board.",
  );
  return patch(
    s,
    "  async function send(mode) {",
    read("send.js") + "\n  async function send(mode) {",
  );
};
exports.spin = (s) => {
  s = patch(
    s,
    "function resetStage(){",
    "function resetStage(){delete root.dataset.spinExample;",
  );
  s = read("invite-display.js") + "\n" + s;
  s = patch(
    s,
    "  function applyArtwork(value) {",
    read("return.js") + "\n  function applyArtwork(value) {",
  );
  s = patch(
    s,
    "    const row=node(board,'div')",
    `    returnButton(board,"board",ids.join(","),"Compare in Share")
    const row=node(board,'div')`,
  );
  s = patch(
    s,
    "      info(winner,piece)",
    `      info(winner,piece)
      returnButton(winner,"artwork",piece.id,"Open winner in Share")`,
  );
  s = patch(
    s,
    "    #board-winner[hidden]",
    `    [data-share-return]{min-height:44px;box-sizing:border-box;border:1px solid #baf764;border-radius:7px;color:#191c21;background:#baf764;font:700 15px system-ui;padding:9px 14px;cursor:pointer}
    #board-winner [data-share-return]{margin-top:12px;width:100%}
    [data-share-return][hidden]{display:none!important}
    [data-share-return]:focus-visible{outline:3px solid #a4dbff;outline-offset:3px}
    #board-winner[hidden]`,
  );
  s = patch(
    s,
    `      }catch{
        status.textContent='Board unavailable.`,
    `      }catch(error){
        if(error?.code==='BOARD_PREVIEW_UNAVAILABLE'){
          status.textContent=error.message
          return
        }
        if(error?.code==='CAPABILITY_DENIED'){
          status.textContent='Board unavailable. Allow Board preview from Maestro Share in Spin permissions, or open the saved board file.'
          return
        }
        status.textContent='Board unavailable.`,
  );

  s = patch(
    s,
    "    if(!input||review.open||!usable())return",
    `    if(input)await reviewSelection(()=>window.readBoardFile(input))
  }
  async function reviewSelection(resolve){
    if(review.open||!usable())return`,
  );
  s = patch(
    s,
    "resolved=await window.readBoardFile(input)",
    "resolved=await resolve()",
  );
  s = patch(
    s,
    "  cancel.onclick=()=>review.close()",
    read("invite-artwork.js") +
      "\n" +
      read("receive.js") +
      "\n  cancel.onclick=()=>review.close()",
  );
  // Member bookmarks carry only the references. A refused read leaves the draw usable.
  s = patch(
    s,
    "      const board=saved.board?.format",
    "      let board=saved.board?.format",
  );
  s = patch(
    s,
    "      applyArtwork({...saved.session.config",
    `      if(!board.images) {
        try {board=await window.withBoardPictures(board)}catch{}
      }
      applyArtwork({...saved.session.config`,
  );
  return s;
};
exports.pictures = (s) =>
  patch(
    s,
    "  window.readBoardFile = async",
    read("resolve.js") + "\n  window.readBoardFile = async",
  );
exports.backend = (dir) => {
  const m = join(dir, "methods.ts"),
    c = join(dir, "catalogue.mjs");
  writeFileSync(
    m,
    patch(
      readFileSync(m, "utf8"),
      "    archivePart:archiveMethod(",
      `    boardPreview:archiveMethod("boardPreview","Read one verified public board thumbnail part.","read",z.strictObject(sourcePart),z.strictObject({...reply,bytes:archiveBytes.optional()})),
    archivePart:archiveMethod(`,
    ),
  );
  writeFileSync(
    c,
    patch(
      readFileSync(c, "utf8"),
      '  if (method !== "archivePart"',
      `  if (method === "boardPreview") {
    if (!parts.previewSlots) return { status: 404 };
    method = "archivePart";
  }
  if (method !== "archivePart"`,
    ),
  );
};
exports.declaration = (name) =>
  name === "share"
    ? { capabilities: ["apps.open"] }
    : {
        capabilities: ["apps.call", "apps.open"],
        calls: [
          { appId: "app_0a20b0e02de92b5c7f78b", methods: ["boardPreview"] },
        ],
      };

// Only a draft is portable as an ordinary Maestro link. An Oyster draw ID
// has no counterpart on the public site, even if the user is signed in.
exports.draftHtml = (html) =>
  patch(
    patch(
      html,
      "[data-share],[data-copy-link],",
      "[data-share]:not([data-draft]),",
    ),
    "[data-fast-copy]{display:none!important}",
    "[data-fast-copy]:not([data-draft]){display:none!important}",
  );
exports.draftResult = (s) => {
  s = patch(
    s,
    "const sync=syncBookmarks",
    `
 const syncDraft=()=>{
   const draft=!session
   button.toggleAttribute('data-draft',draft)
   get('fast-copy').toggleAttribute('data-draft',draft)
   if(draft)button.removeAttribute('aria-controls')
   else button.setAttribute('aria-controls',sheet.id)
   if(!draft && get('share-dialog').open)get('share-dialog').close()
 }
 const sync=syncBookmarks`,
  );
  s = patch(s, "sync(active)", "sync(active);syncDraft()");
  s = patch(
    s,
    "button.setAttribute('aria-controls',sheet.id)\n button.addEventListener",
    "syncDraft()\n button.addEventListener",
  );
  return patch(
    s,
    "event.stopImmediatePropagation()",
    "if(!session&&!playing&&!transferring)return\n  event.stopImmediatePropagation()",
  );
};
exports.draftLinks = (s) => {
  s = patch(
    s,
    "function openShare(manualCopy = false) {",
    "function openShare(manualCopy = false) { if(session||playing||transferring)return;",
  );
  return patch(
    s,
    "if (session) return shareUrl(session.id);",
    "if(session||playing||transferring)return null;",
  );
};

// Only a draw started here has a known preset. Imported receipts and
// resumed account records carry choices but no trustworthy preset ID.
exports.replay = (s) => {
  s = patch(
    s,
    " const useConfig=(config,edit=false)=>{",
    read("directory.js") + "\n const useConfig=(config,edit=false)=>{",
  );
  s = patch(
    s,
    "packId !== initialPack || !pack",
    "packId !== (index.dataset.presetIndex || initialPack) || !pack",
  );
  s = patch(
    s,
    "let packId = lookupPack",
    "let localPreset;\n  let packId = lookupPack",
  );
  s = patch(
    s,
    "owner = created.owner;",
    "owner = created.owner; localPreset={id:created.session.id,preset:lookupPack(packId)?.id};",
  );
  s = patch(
    s,
    "const checked=validateSpinConfig(config)",
    "const preset=session && session.id===localPreset?.id ? localPreset.preset : undefined;\n  const checked=validateSpinConfig(config)",
  );
  return patch(
    s,
    "new CustomEvent('wheelmix',{detail:checked})",
    "new CustomEvent('wheelmix',{detail:{...checked,preset}})",
  );
};
exports.replayEditor = (s) => {
  s = patch(
    s,
    "  function update(remember = true,",
    `  let pendingPresetAddress;
  function update(remember = true,`,
  );
  s = patch(
    s,
    "if(url.href!==location.href) history.replaceState(null,'',url);",
    `clearTimeout(pendingPresetAddress);
      // Keep rendering synchronous. Only coalesce the iframe address bar writes.
      if(url.href!==location.href) pendingPresetAddress=setTimeout(()=>{
        const current=new URL(location.href);
        for(const key of ['preset','rounds','variant']){
          if(url.searchParams.has(key))current.searchParams.set(key,url.searchParams.get(key));
          else current.searchParams.delete(key);
        }
        if(current.href!==location.href)history.replaceState(null,'',current);
      },180);`,
  );
  s = patch(
    s,
    '  field("open").onclick = () => input.click();',
    read("invite.js") + '\n  field("open").onclick = () => input.click();',
  );
  s = patch(
    s,
    "    const { v } = pending;",
    `    const { v } = pending;
    const priorDisplay=v.mode?appearance({check:v.mode}):null
    if(v.mode&&!priorDisplay){note.textContent="Finish the draw before opening an invitation.";return}`,
  );
  s = patch(
    s,
    "    restoreDraft(v);",
    `    restoreDraft(v);
    if(v.mode){previous.display=priorDisplay;appearance(v.mode);if(v.artwork)undo.dispatchEvent(new CustomEvent("invite-artwork",{detail:v.artwork}));previous.appliedMode=JSON.stringify(appearance());address.value=""}`,
  );
  s = patch(
    s,
    "    if (old.after !== fingerprint()) {",
    "    if (old.display && old.appliedMode !== JSON.stringify(appearance()) || old.after !== fingerprint()) {",
  );
  s = patch(
    s,
    "    restoreDraft(old.v, old);",
    `    restoreDraft(old.v, old);
    if(old.display)appearance(old.display)`,
  );
  return patch(
    s,
    "quickEdit({ preset: 'custom', question: wheel.question, bestOf: wheel.bestOf,",
    "quickEdit({ preset: lookupPack(event.detail.preset)?.id ?? 'custom', question: wheel.question, bestOf: wheel.bestOf,",
  );
};

// Oyster accepts 1,024 UI files. Keep full-size posters as downloadable
// JPEGs. Embed the smallest verified WebP covers in one local script.
exports.coverIndex = (dir) => {
  const fs = require("node:fs");
  const names = Object.keys(JSON.parse(read("../../explorer/covers.json")));
  const covers = names.map((path) => ({
    path,
    data: fs.readFileSync(join(dir, path)),
  }));
  covers.sort(
    (a, b) => a.data.length - b.data.length || (a.path < b.path ? -1 : 1),
  );
  const index = {};
  for (const { path, data } of covers.slice(0, 135)) {
    index[path] = "data:image/webp;base64," + data.toString("base64");
  }
  fs.writeFileSync(
    join(dir, "covers.js"),
    "window.spinCoverIndex=Object.freeze(" + JSON.stringify(index) + ");",
    { flag: "wx" },
  );
  // dir is a fresh copy made by boards/build.mjs, after stageCovers verified each file.
  for (const path of Object.keys(index)) fs.unlinkSync(join(dir, path));
};
exports.coverLookup = (src, library) => {
  const helper =
    "function spinCover(path){return window.spinCoverIndex[path] || '.'+path}\n";
  return (
    helper +
    (library
      ? patch(
          src,
          "target.src = target.dataset.cover.replace(/^\\//,'./');",
          "target.src = spinCover(target.dataset.cover);",
        )
      : patch(
          src,
          "return '.'+baseArtwork(id,thumbnail)",
          "return spinCover(baseArtwork(id,thumbnail))",
        ))
  );
};

// The app frame has an opaque origin. Request local artwork anonymously
// before setting src so drawing it does not prevent PNG export.
exports.posterHtml = (html) =>
  patch(
    patch(
      html,
      "data-pack-preview",
      'crossorigin="anonymous" data-pack-preview',
    ),
    '<script src="./local.js">',
    '<script src="./covers.js"></script><script src="./local.js">',
  );
exports.iconSource = (src) =>
  patch(
    src,
    "image.src = iconUrl(name);",
    "image.crossOrigin='anonymous';image.src = iconUrl(name);",
  );
