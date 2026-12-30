import {compareDraft,describe} from './compare.mjs'
import {imageSource} from './media.js'
import {picturePanel} from './picture-panel.js'
// Linkarooie · owner workspace. Only a confirmed snapshot reaches installation readers.
window.mountEditor = function mountEditor(root, initialState) {
  const kit = window.linkarooie;
  const copy = value => structuredClone(value);
  const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  const make = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  const groups = ['cards','tags','achievements'];
  const limits = {cards:64,tags:12,achievements:8};
  const names = {config:'Profile',pictures:'Pictures',cards:'Cards',tags:'Tags',achievements:'Achievements',files:'Files'};
  const icons = ['link','book','code','music','video','game','heart','star'];
  const settings = ['title','intro','theme','layout','handle','website','github','bluesky','linkedin'];
  const upper = s => s.charAt(0).toUpperCase()+s.slice(1);
  const count = (profile, published=false) => groups.map(k=>{
    const n = profile[k].filter(item=>!published || item.status==='published').length;
    return n+' '+(n===1?k.slice(0,-1):k);
  }).join(' · ');
  const shell = make('section',undefined,'lk-editor');
  shell.setAttribute('aria-label','Profile editor');
  root.replaceChildren(shell);
  shell.innerHTML = `<style>
.lk-editor{--ink:#161b1e;--rim:#b7bec0;--key:#fafbfb;--accent:#ff6534;--mute:#49555c;--panel:#eaedee;font:15px/1.45 system-ui,sans-serif;color:var(--ink);text-align:left;overflow-wrap:anywhere;width:100%;max-width:1100px;margin:auto;padding:clamp(8px,2.4vw,28px);color-scheme:light;container:editor / inline-size}
.lk-editor,.lk-editor *{box-sizing:border-box}
.lk-editor [hidden]{display:none!important}
.lk-editor :is(p,h2,h3,ol){margin:0;padding:0}
.lk-editor h2{font:720 25px/1.15 system-ui;letter-spacing:-.7px}
.lk-editor h3{font:690 18px/1.3 system-ui;letter-spacing:-.3px}
.lk-editor small,.lk-editor .stamp{font:600 12px/1.5 ui-monospace,monospace;letter-spacing:.04em}
.lk-editor .stamp{text-transform:uppercase}
.lk-editor .case{padding:clamp(10px,2cqi,22px);background:var(--panel);border:1px solid var(--rim);border-radius:18px;box-shadow:0 3px 0 #afb6b9,0 9px 25px #18252a12}
.lk-editor .screen{padding:16px;border-radius:9px;background:#202628;color:white;box-shadow:inset 0 2px 6px #101619;border:1px solid #080c0d}
.lk-editor .screen small{color:#d1dbdb}
.lk-editor .lamp{display:flex;align-items:center;gap:9px}
.lk-editor .lamp:before{content:"";border-radius:50%;background:#b5c2c3;width:10px;height:10px;box-shadow:0 0 0 2px #0f1416}
.lk-editor .lamp[data-on=true]:before{background:#68f3b6}
.lk-editor .signal{color:#ff986b}
.lk-editor .row,.lk-editor .keys{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.lk-editor .row{justify-content:space-between}
.lk-editor .stack{display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}
.lk-editor .desk{display:grid;grid-template-columns:210px minmax(0,1fr);gap:18px;align-items:start}
.lk-editor .work{background:#f9fafa;border:1px solid #c5ccce;padding:clamp(12px,2cqi,24px);border-radius:12px;scroll-margin-top:95px}
.lk-editor button,.lk-editor input::file-selector-button{font:650 14px/1.2 system-ui;letter-spacing:0;color:var(--ink);background:var(--key);border:1px solid #aab3b6;box-shadow:0 2px 0 #929b9d;border-radius:8px;padding:10px 13px;min-height:44px;cursor:pointer;margin:0;text-transform:none;transition:none}
.lk-editor button.primary{background:var(--accent);color:#121619;border-color:#bd461f;box-shadow:0 2px 0 #a83c17}
.lk-editor button.dark,.lk-editor button[aria-pressed=true]{background:#272e31;color:white;border-color:#12191b;box-shadow:0 2px 0 #0b0f11}
.lk-editor button.danger{color:#942d18}
.lk-editor button:disabled{opacity:.49;cursor:default}
.lk-editor button:enabled:hover{filter:brightness(.95)}
.lk-editor button:enabled:active{transform:translateY(2px);box-shadow:none}
.lk-editor :focus-visible{outline:3px solid #0067bf;outline-offset:3px}
.lk-editor .banks{display:flex;flex-direction:column;gap:8px}
.lk-editor .banks button{display:flex;align-items:center;justify-content:space-between;gap:6px}
.lk-editor .banks button[aria-pressed=true] small{color:#ffad84}
.lk-editor .fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px 16px}
.lk-editor label{display:grid;gap:6px;color:var(--ink);font:640 14px/1.4 system-ui}
.lk-editor .wide{grid-column:1/-1}
.lk-editor :is(input,textarea,select){color:var(--ink);background:white;border:1px solid #899699;border-radius:7px;font:400 16px/1.4 system-ui;letter-spacing:normal;min-height:44px;width:100%;min-width:0;padding:9px 10px;box-shadow:inset 0 2px 2px #17272d09}
.lk-editor select{appearance:none;-webkit-appearance:none;padding-right:34px;background:linear-gradient(45deg,transparent 50%,#223036 50%) right 18px center / 6px 6px no-repeat,linear-gradient(135deg,#223036 50%,transparent 50%) right 12px center / 6px 6px no-repeat white}
@media(forced-colors:active){.lk-editor select{appearance:auto}}
.lk-editor textarea{resize:vertical;min-height:78px}
.lk-editor input[type=checkbox]{width:22px;height:22px;min-height:0;accent-color:#222a2d}
.lk-editor label.check{display:flex;align-items:center;min-height:44px}
.lk-editor input[type=file]{padding:8px}
.lk-editor .hint{color:var(--mute);font:400 14px/1.45 system-ui}
.lk-editor .rule{border-top:1px solid #c7ced0;padding-top:14px}
.lk-editor #lk-status,.lk-editor .alert{font-size:14px;scroll-margin-top:110px}
.lk-editor .error,.lk-editor .alert:not(:empty){padding:10px;background:#ffe2d7;color:#852410;border-radius:6px}
.lk-editor .entry{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
.lk-editor .entry>div:first-child{flex:1 1 160px}
.lk-editor .entry button{min-width:44px;padding:8px}
.lk-editor .entry .keys{gap:6px}
.lk-editor .changes{max-height:36dvh;overflow:auto}
.lk-editor dialog{color:var(--ink);background:#f6f8f8;padding:clamp(16px,3vw,28px);border:1px solid #9aabad;border-radius:16px;width:min(590px,calc(100% - 24px));max-height:92dvh;margin:auto;box-shadow:0 18px 80px #0d141960}
.lk-editor .lk-comparison{margin:0;min-width:0;padding:12px;border:1px solid #899699;border-radius:10px;overflow-wrap:anywhere}
.lk-editor .lk-comparison dt{font-weight:650}
.lk-editor .lk-comparison dd{margin:0 0 8px;white-space:pre-wrap}
.lk-editor .lk-comparison summary{cursor:pointer;font-weight:700}
.lk-editor .lk-comparison legend{font-weight:750;max-width:100%}
.lk-editor .lk-comparison span{white-space:pre-wrap;overflow-wrap:anywhere}
.lk-editor .lk-comparison img{max-width:100%;max-height:135px;object-fit:contain}
.lk-editor .lk-comparison input[type=radio]{width:20px;height:20px;min-height:0;accent-color:#075ccc}
.lk-editor dialog::backdrop{background:#11181db3}
@container editor (max-width:760px){
.lk-editor .desk{grid-template-columns:minmax(0,1fr);gap:12px}
.lk-editor .banks{display:flex;flex-direction:row;flex-wrap:wrap}
.lk-editor .banks button{flex:1 1 auto;justify-content:center;padding:8px;font-size:13px}
.lk-editor .banks small{font-size:11px}}
@media(max-width:620px){.lk-editor .fields{grid-template-columns:minmax(0,1fr)}}
@container editor (max-width:520px){
.lk-editor .fields{grid-template-columns:minmax(0,1fr)}
.lk-editor .screen{padding:12px}
.lk-editor .keys button{flex:auto;padding:9px}
.lk-editor .stack{gap:12px}}
.lk-editor .picture-grid{display:grid;grid-template-columns:minmax(160px,1fr) minmax(0,2fr);gap:12px}
.lk-editor .picture{display:flex;flex-direction:column;padding:14px;border:1px solid var(--rim);background:#e0e5e6;border-radius:12px;min-width:0}
.lk-editor .picture[data-slot=shareImage]{grid-column:1/-1}
.lk-editor .picture-frame{display:grid;place-items:center;background:#202628;color:#f97342;font:720 28px ui-monospace,monospace;border-radius:7px;overflow:hidden;width:100%}
.lk-editor .picture-frame img{display:block;width:100%;height:100%;object-fit:cover}
.lk-editor .picture[data-slot=avatar] .picture-frame{max-width:156px;border-radius:50%;align-self:center}
.lk-editor .picture[data-slot=shareImage] .picture-frame{max-width:480px}
.lk-editor .picture label{position:relative;text-align:center;padding:12px 8px;display:block;cursor:pointer;background:#272e31;color:white;border-radius:8px;font-weight:650}
.lk-editor .picture label:focus-within{outline:3px solid #ae3e16;outline-offset:3px}
.lk-editor .picture input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%;height:100%;min-width:0}
@container editor (max-width:760px){.lk-editor .picture-grid{grid-template-columns:minmax(0,1fr)}}
</style>
<div class="case stack">
  <div class="screen stack">
    <div class="row"><span id="lk-state" class="stamp lamp"></span><small id="lk-version"></small></div>
    <div class="row"><h2 id="lk-head"></h2><strong class="stamp signal" id="lk-changed"></strong></div>
  </div>
  <div class="row">
    <div class="keys"><button id="lk-save" class="primary">Save draft</button><button id="lk-preview">Preview</button></div>
    <div class="keys"><button id="lk-undo">Undo</button><button id="lk-redo">Redo</button></div>
  </div>
  <div role="status" id="lk-status" tabindex="-1"></div>
  <button id="lk-compare" hidden>Compare saved draft</button>
  <div class="desk">
    <nav class="banks" aria-label="Edit profile"></nav>
    <div class="work stack" id="lk-work"></div>
  </div>
  <div class="row rule">
    <div class="keys"><button id="lk-show" class="dark">Show in Oyster</button><button id="lk-hide">Hide from Oyster</button></div>
    <button id="lk-reload">Reload draft</button>
  </div>
  <p class="hint" id="lk-note"></p>
</div>
<dialog aria-labelledby="lk-dialog-title"></dialog>`;
  const $ = id => shell.querySelector('#lk-'+id);
  const pane = $('work'), dialog = shell.querySelector('dialog');
  const button = (label,run,id='',cls='')=>{
    const b = make('button',label,cls);
    b.type='button';
    if(id) b.id='lk-'+id;
    b.onclick=run;
    return b;
  };
  shell.querySelectorAll('button').forEach(b=>b.type='button');
  let state=copy(initialState), saved=state.profile||kit.blank(), draft=copy(saved);
  let tab='config', busy=false, disposed=false, editing=false, grouping='', conflict=false;
  const past=[], future=[];
  const dirty=()=>!equal(draft,saved);
  function status(message,error=false){
    const n=$('status');
    n.textContent=message;
    n.className=error?'error':'hint';
    if(error) n.focus();
  }
  function sync(){
    const changed=dirty(), shown=Boolean(state.shownHandle);
    root.dataset.dirty=String(changed||editing);
    $('head').textContent=draft.config.title.trim()||'Untitled profile';
    $('version').textContent='DRAFT / '+String(state.version).padStart(3,'0');
    $('state').dataset.on=String(shown);
    $('state').textContent=shown?'Oyster / @'+state.shownHandle+' · v'+state.shownVersion:'Only you';
    $('changed').textContent=changed?'Unsaved':state.version?'Saved':'New';
    $('undo').disabled=!past.length;
    $('redo').disabled=!future.length;
    $('compare').hidden=!conflict;
    $('save').disabled=conflict||(!changed&&!!state.profile);
    $('show').disabled=conflict||changed||!state.profile||!draft.config.handle.trim();
    $('hide').disabled=conflict||!shown;
    $('note').textContent=conflict?'Compare the saved draft before saving again. You can still export your edits.':
      !draft.config.handle.trim()?'Choose a handle and save your draft before showing it in Oyster.':
      shown?'Saving a draft leaves the current reader copy in place. Show it again to replace that copy.':
      'Save your draft, then confirm which items readers in this Oyster installation can see.';
    for(const key of groups) $('tab-'+key).querySelector('small').textContent=String(draft[key].length).padStart(2,'0');
  }
  function checkpoint(){
    past.push(copy(draft));
    if(past.length>40) past.shift();
    future.length=0;
  }
  function update(next, message){
    if(!equal(draft,next)) checkpoint();
    draft=next;
    render();
    status(message);
  }
  function travel(from,to){
    if(!from.length)return;
    to.push(draft);
    draft=from.pop();
    render();
    status(dirty()?'Edits restored. Save draft to keep them.':'Back to the saved draft.');
  }
  $('undo').onclick=()=>travel(past,future);
  $('redo').onclick=()=>travel(future,past);
  function close(){
    dialog.close();
    dialog.replaceChildren();
    editing=false;
    sync();
  }
  dialog.oncancel=e=>{e.preventDefault(); e.stopPropagation(); close()};
  dialog.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation()});
  function modal(title){
    const section=make('div',undefined,'stack'), heading=make('h2',title);
    heading.id='lk-dialog-title';
    section.append(heading);
    dialog.replaceChildren(section);
    return section;
  }
  function confirmAction(title, explanation, action, run, danger=false, details=null){
    const section=modal(title), keys=make('div',undefined,'keys');
    section.append(make('p',explanation));
    if(details)section.append(details);
    const cancel=button('Cancel',close,'cancel');
    keys.append(cancel,button(action,()=>{close();run()},'confirm',danger?'danger':'primary'));
    section.append(keys);
    dialog.showModal();
    cancel.focus();
  }
  function field(target, values, key, title, format=2048, wide=false, changed=()=>{}){
    const check=format===true, select=Array.isArray(format);
    const label=make('label',title,check?'check':wide?'wide':'');
    const node=make(select?'select':key==='description'||key==='intro'?'textarea':'input');
    node.id='lk-'+(values===draft.config?'':'item-')+key;
    label.htmlFor=node.id;
    if(select)for(const value of format)node.add(new Option(upper(value)||'No group',value));
    if(check){
      node.type='checkbox';
      node.checked=values[key];
      label.prepend(node);
    }else{
      if(!select){
        node.maxLength=format;
        if(format===2048){node.inputMode='url';node.placeholder='https://';node.spellcheck=false}
        if(key==='date')node.placeholder='YYYY, YYYY-MM or YYYY-MM-DD';
      }
      node.value=values[key];
      label.append(node);
    }
    node.onblur=()=>{grouping=''};
    node.oninput=()=>{
      if(values===draft.config){
        if(grouping!==key) checkpoint();
        grouping=select?'':key;
        status('Save draft to keep your edits.');
      }
      values[key]=check?node.checked:node.value;
      changed();
      sync();
    };
    target.append(label);
  }
  function config(){
    const first=make('div',undefined,'fields'), links=make('div',undefined,'fields');
    const add=(...args)=>field(first,draft.config,...args);
    add('title','Title',80);
    add('handle','Handle',40);
    add('intro','Introduction',240,true);
    add('theme','Theme',['midnight','daylight']);
    add('layout','Layout',['profile','grid','editorial','compact']);
    for(const [key,label] of Object.entries({website:'Website',github:'GitHub',bluesky:'Bluesky',linkedin:'LinkedIn',x:'X',avatar:'Portrait URL',banner:'Banner URL',shareImage:'Social preview image URL'}))
      field(links,draft.config,key,label);
    pane.append(make('h2','Profile'),first,make('h3','Links and images','rule'),
      make('p','Use full HTTPS addresses. Image links travel with the profile. These addresses stay as links. Use Pictures to show images in Oyster.','hint'),links);
  }
  function edit(index){
    const key=tab, name=key.slice(0,-1), prev=draft[key][index];
    const original=prev||{id:crypto.randomUUID(),status:'draft',description:'',
      ...(key==='tags'?{label:'',citationLabel:'',citationURL:'',relatedLabel:'',relatedURL:''}:
        {title:'',url:'',icon:key==='cards'?'link':'star',...(key==='cards'?{pinned:false,group:''}:{date:''})})};
    const item=copy(original);
    const section=modal((prev?'Edit ':'Add ')+name), fields=make('div',undefined,'fields');
    section.id='lk-item-form';
    const add=(k,label,opts,wide)=>field(fields,item,k,label,opts,wide,()=>{editing=!equal(item,original)});
    if(key==='tags')add('label','Label',40,true);
    else add('title','Title',100,true);
    add('description','Description',240,true);
    if(key==='tags'){
      for(const prefix of ['citation','related']){
        add(prefix+'Label',upper(prefix)+' label',100);
        add(prefix+'URL',upper(prefix)+' URL');
      }
    }else{
      add('url','Destination URL',2048,true);
      if(key==='cards') add('group','Group',['','Music','Games','Projects','Writing','Connect']);
      else add('date','Date',10);
      add('icon','Icon',icons);
    }
    add('status','Visibility',['draft','published','hidden']);
    if(key==='cards')add('pinned','Pin to Featured',true);
    const error=make('div','','alert'),keys=make('div',undefined,'keys');
    error.setAttribute('role','alert');
    keys.append(button('Cancel',close,'cancel-item'),button(prev?'Apply changes':'Add '+name,()=>{
      try{
        const next=copy(draft);
        next[key][index]=item;
        // An incomplete profile field must not trap the user in the item dialog.
        const validated=kit.validate({...next,config:kit.blank().config});
        next[key][index]=validated[key][index];
        close();
        update(next,upper(name)+(prev?' updated.':' added.')+' Save draft to keep your changes.');
        focusRow(index);
      }catch(e){error.textContent=e.message;error.scrollIntoView({block:'nearest'})}
    },'apply-item','primary'));
    section.append(fields,make('p','Only Published items appear in Preview. To make them visible to readers, save your draft and choose Show in Oyster.','hint'),error,keys);
    dialog.showModal();
    fields.querySelector('input').focus();
  }
  function focusRow(i){
    const rows=pane.querySelectorAll('[data-item-id]');
    (rows[i]?.querySelector('button')||$('add-'+tab)).focus();
  }
  function collection(){
    const key=tab, items=draft[key], singular=key.slice(0,-1);
    const bar=make('div',undefined,'row'), list=make('ol',undefined,'stack');
    const add=button('Add '+singular,()=>edit(items.length),'add-'+key,'dark');
    add.disabled=items.length>=limits[key];
    bar.append(make('h2',names[key]),add);
    pane.append(bar,make('p',items.length+' of '+limits[key]+(key==='cards'?' cards · '+items.filter(i=>i.pinned).length+' of 8 pinned. Featured cards appear first.':' '+key+'.'),'hint'),list);
    if(!items.length)pane.append(make('p','Add '+(key==='achievements'?'an ':'a ')+singular+' to start your list.','rule'));
    items.forEach((item,i)=>{
      const row=make('li',undefined,'entry rule'), title=item.title||item.label;
      row.dataset.itemId=item.id;
      const info=make('div'), keys=make('div',undefined,'keys');
      info.append(make('small',[String(i+1).padStart(2,'0'),item.status,item.pinned?'Pinned':'',item.group,item.date].filter(Boolean).join(' / '),'stamp'),make('h3',title));
      const action=(kind,text,label,run,disabled=false)=>{
        const b=button(text,run,'',kind==='delete'?'danger':'');
        b.dataset.action=kind;
        b.disabled=disabled;
        b.setAttribute('aria-label',label+' '+title);
        keys.append(b);
      };
      action('edit','Edit','Edit',()=>edit(i));
      function move(j){
        const next=copy(draft);
        [next[key][i],next[key][j]]=[next[key][j],next[key][i]];
        update(next,'Moved to position '+(j+1)+'. Save draft to keep this order.');
        focusRow(j);
      }
      action('up','↑','Move up',()=>move(i-1),i===0);
      action('down','↓','Move down',()=>move(i+1),i===items.length-1);
      action('delete','Delete','Delete',()=>confirmAction('Delete '+singular+'?','Remove “'+title+'” from this draft? You can undo this edit.','Delete',()=>{
        const next=copy(draft);
        next[key].splice(i,1);
        update(next,'Removed from the draft. Save draft to keep this change.');
        focusRow(Math.min(i,next[key].length-1));
      },true));
      row.append(info,keys);
      list.append(row);
    });
  }
  const settingsFormat='linkarooie.profile-settings', fullFormat='linkarooie.collection';
  async function lock(run){
    if(busy||disposed)return;
    busy=true;
    shell.inert=true;
    try{await run()}
    catch(e){if(!disposed)status(e.message||'Could not finish. Your edits are still here.',true)}
    finally{
      busy=false;
      shell.inert=false;
      if(!disposed){
        sync();
        if($('status').classList.contains('error'))$('status').focus();
      }
    }
  }
  function exportFile(full){
    lock(async()=>{
      const profile=kit.validate(draft);
      const file=full?{format:fullFormat,version:profile.media?2:1,profile}:
        {format:settingsFormat,version:1,config:Object.fromEntries(settings.map(key=>[key,profile.config[key]]))};
      await kit.save(file.format+'.json',new Blob([JSON.stringify(file,null,2)+'\n'],{type:'application/json'}));
      if(!disposed)status('Check your downloads for '+file.format+'.json.');
    });
  }
  function importFile(file){
    if(!file)return;
    lock(async()=>{
      if(file.size>1024*1024)throw Error('Choose a Linkarooie file up to 1 MiB.');
      let data;
      try{data=JSON.parse(await file.text())}
      catch{throw Error('Choose a readable JSON file.')}
      if(disposed)return;
      const full=data?.format===fullFormat;
      const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
      if(!exact(data,['format','version',full?'profile':'config'])||data.version!==(full&&data.profile?.media?2:1)||
        (!full&&(data.format!==settingsFormat||!exact(data.config,settings)||new TextEncoder().encode(JSON.stringify(data)).length>32768)))
        throw Error('Choose a Linkarooie collection (version 1 or 2) or a version 1 settings file.');
      const next=kit.validate(full?data.profile:{...draft,config:{...draft.config,...data.config}});
      if(full && next.media)for(const encoded of Object.values(next.media)){
        const image=new Image()
        image.src='data:image/jpeg;base64,'+encoded
        try{await image.decode()}catch{throw Error('An attached picture is unreadable. Your current draft is unchanged.')}
      }
      if(disposed)return
      const changes=make('div',undefined,'changes stack');
      for(const key of Object.keys(next.config))if(draft.config[key]!==next.config[key]){
        changes.append(make('p',upper(key)+' · '+(draft.config[key]||'Empty')+' → '+(next.config[key]||'Empty')));
      }
      if(full)for(const key of ['avatar','banner','shareImage']){
        if(draft.media?.[key]!==next.media?.[key])changes.append(make('p',({avatar:'Portrait',banner:'Banner',shareImage:'Social preview'})[key]+' · '+(next.media?.[key]?'Use file copy':'Remove copy')))
      }
      if(full)for(const key of groups)changes.append(make('p',names[key]+' · '+draft[key].length+' → '+next[key].length+' · '+(next[key].map(item=>item.title||item.label).join(', ')||'None')));
      if(!changes.children.length){status('These settings already match your draft.');return}
      confirmAction(full?'Replace the local collection?':'Apply settings?',full?
        'Replace all local fields and lists, including unsaved edits. Your saved draft and reader copy stay as they are.':
        'Keep your lists, X and image links. Only these settings will change in your local draft.',
        full?'Replace collection':'Apply settings',()=>{
          tab='config';
          update(next,'File loaded locally. Review the draft before saving.');
          $('title').focus();
        },full,changes);
    });
  }
  function files(){
    const input=make('input');
    input.id='lk-import';
    input.type='file';
    input.accept='.json,application/json';
    input.onchange=()=>{const file=input.files[0];input.value='';importFile(file)};
    const label=make('label','Review a collection or settings file');
    label.htmlFor=input.id;
    label.append(input);
    const clear=button('Remove saved draft',()=>confirmAction('Remove saved draft?',
      'Permanently delete your saved profile and all its lists from this Oyster installation. Export a collection first if you want a copy. This cannot be undone.',
      'Remove saved draft',()=>request('clearProfile'),true),'clear','danger');
    clear.disabled=conflict||dirty()||!state.profile||!!state.shownHandle;
    pane.append(make('h2','Files'),make('h3','Complete collection'),
      make('p',count(draft)+'. Includes all pictures, unsaved edits, drafts and hidden items. Files with pictures require a v2 reader. Keep this copy private.','hint'),
      button('Export collection',()=>exportFile(true),'export-profile','dark'),
      make('h3','Portable settings','rule'),make('p','The original Linkarooie format carries your title, introduction, theme, layout, handle, website, GitHub, Bluesky and LinkedIn.','hint'),
      button('Export settings',()=>exportFile(false),'export-settings'),
      make('h3','Import','rule'),label,make('p','Review the changes first. Importing edits your local draft only.','hint'),
      make('h3','Remove your profile','rule'),make('p','Hide the reader copy and save any edits before removing your draft.','hint'),clear);
  }
  function render(){
    grouping='';
    for(const key in names)$('tab-'+key).setAttribute('aria-pressed',String(tab===key));
    pane.replaceChildren();
    if(tab==='config')config();
    else if(tab==='pictures')picturePanel({pane,draft,make,button,update,lock});
    else if(tab==='files')files();
    else collection();
    sync();
  }
  $('compare').onclick=()=>lock(async()=>{
    const mine=kit.validate(draft);
    status('Reading the saved draft…');
    const latest=await kit.api('loadProfile',{});
    if(disposed)return;
    if(latest?.status!==200 || !Number.isSafeInteger(latest.version) || latest.version<state.version)
      throw Error('Could not compare this draft. Your edits are here. Try again.');
    if(latest.version===state.version){
      if(!equal(latest.profile,state.profile))throw Error('Check the signed-in account before reloading. Export your edits first.');
      conflict=false;
      render();
      status('The saved draft has not changed. Check the handle or retry your last action.');
      return;
    }
    if(!latest.profile)throw Error('The saved profile was removed. Export your edits before reloading.');
    const remote=kit.validate(latest.profile);
    const plan=compareDraft(saved,mine,remote),decisions=new Map();
    const section=modal('Compare saved draft');
    const intro=make('p',plan.rows.length
      ?'Review changes from the other session. Unrelated edits stay together. Choose a version where both sessions changed the same field.'
      :'The saved content matches your edits or only the reader state changed.');
    section.append(intro,make('p','Saved version '+latest.version+'. '+(latest.shownHandle?'Readers see @'+latest.shownHandle+' from version '+latest.shownVersion+'.':'Only you can see this profile.')+' Applying changes does not save or show the draft.','hint'));
    const error=make('p','','error');
    error.setAttribute('role','alert');
    const apply=button('Apply to draft',()=>{
      try{
        const merged=kit.validate(plan.resolve(decisions));
        if(!equal(draft,merged))checkpoint();
        future.length=0;
        state=latest;
        saved=remote;
        draft=merged;
        conflict=false;
        close();
        render();
        status(dirty()?'Changes combined. Check visibility and save the draft.':'Using the saved draft.');
        $('status').focus();
      }catch(e){error.textContent=e.message;error.scrollIntoView({block:'nearest'})}
    },'apply-comparison','primary');
    const ready=()=>{apply.disabled=plan.rows.some(row=>row.conflict&&!decisions.has(row))};
    const keys=make('div',undefined,'keys');
    const cancel=button('Cancel',close,'cancel');
    for(const [index,row] of plan.rows.entries()){
      if(row.link){
        const context=make('details',undefined,'lk-comparison');
        context.append(make('summary','Compare link details · '+row.link.saved.title));
        context.open=true;
        for(const [side,value] of Object.entries(row.link)){
          const list=make('dl');
          for(const key of ['title','description','url','status']){
            list.append(make('dt',({url:'Destination',status:'Visibility'})[key]||upper(key)),make('dd',value[key]||'Empty'));
          }
          context.append(make('h3',side==='saved'?'Saved link':'My link'),list);
        }
        section.append(context);
      }
      const field=make('fieldset',undefined,'lk-comparison stack');
      field.append(make('legend',row.title));
      for(const side of ['saved','mine']){
        const value=row[side],view=make('div',undefined,'stack');
        const name=side==='saved'?'Saved':'My edits';
        if(row.conflict){
          const option=make('label',undefined,'check'),radio=make('input');
          radio.type='radio';
          radio.name='lk-choice-'+index;
          radio.value=side;
          radio.onchange=()=>{if(radio.checked){decisions.set(row,side);ready()}};
          option.append(radio,side==='saved'?'Use saved value':'Keep my edits');
          view.append(option);
        }else view.append(make('strong',side==='saved'?'Saved change':'Previously'));
        if(row.kind==='image'&&value){
          const img=make('img');
          img.src=imageSource(value);
          img.alt=name+' · '+row.title;
          view.append(img);
        }else view.append(make('span',describe(row,value)));
        field.append(view);
      }
      section.append(field);
    }
    ready();
    keys.append(cancel,apply);
    section.append(error,keys);
    status('Review the saved draft or cancel to keep editing.');
    dialog.showModal();
    cancel.focus();
    dialog.scrollTop=0;
  });
  function request(method){
    return lock(async()=>{
      const payload=method==='loadProfile'?{}:{version:state.version};
      if(method==='saveProfile')payload.profile=kit.validate(draft);
      const keep=method==='hideProfile'&&dirty();
      status('Waiting for Oyster…');
      let result;
      try{result=await kit.api(method,payload,text=>{if(!disposed)status(text)})}
      catch{
        if(method==='saveProfile'&&!disposed){
          conflict=true;
          render();
          throw Error('Save was not confirmed. Compare the saved draft before trying again.');
        }
        throw Error('Oyster did not confirm the request. Export your edits before reloading to check.')
      }
      if(disposed)return;
      if(result?.status!==200){
        if(result?.status===409){
          conflict=true;
          render();
          throw Error('The saved draft or handle changed. Compare the versions before you save or reload.');
        }
        if([401,403].includes(result?.status))throw Error('Check that you are signed in as the owner. Your edits are still here.');
        throw Error(result?.error||'Oyster did not confirm the request. Export your edits before reloading.');
      }
      const normalized=result.profile?kit.validate(result.profile):kit.blank();
      state=result;
      saved=normalized;
      conflict=false;
      if(!keep)draft=copy(saved);
      if(method==='clearProfile'||method==='loadProfile'){
        past.length=0;
        future.length=0;
      }
      render();
      status(({loadProfile:'Loaded the latest draft.',saveProfile:'Draft saved. The reader copy stays unchanged.',showProfile:'Readers in this Oyster installation can now see @'+state.shownHandle+'.',hideProfile:'Hidden from Oyster. Your draft is still here.',clearProfile:'Saved profile removed.'})[method]);
      $('status').scrollIntoView({block:'nearest'});
    });
  }
  $('reload').onclick=()=>dirty()?confirmAction('Reload the saved draft?','This discards your local edits and undo history. Export a collection first to keep a copy.','Reload draft',()=>request('loadProfile'),true):request('loadProfile');
  $('save').onclick=()=>request('saveProfile');
  $('preview').onclick=()=>{
    try{kit.preview(kit.validate(draft))}
    catch(e){status(e.message,true)}
  };
  $('show').onclick=()=>{
    const handle=saved.config.handle;
    confirmAction('Show @'+handle+' in Oyster?',
      'Readers in this private Oyster installation will see your profile details, attached pictures and published items. '+count(saved,true)+'. '+
      (state.shownHandle?'This replaces the copy at @'+state.shownHandle+'. ':'')+'Your external site stays unchanged.',
      'Show in Oyster',()=>request('showProfile'));
  };
  $('hide').onclick=()=>confirmAction('Hide @'+state.shownHandle+' from Oyster?',
    'Readers can no longer open this copy. Your saved draft and local edits stay here.','Hide from Oyster',()=>request('hideProfile'),true);
  for(const [key,label] of Object.entries(names)){
    const b=button(label,()=>{tab=key;render()},'tab-'+key);
    b.setAttribute('aria-controls','lk-work');
    if(groups.includes(key))b.append(make('small',''));
    shell.querySelector('.banks').append(b);
  }
  render();
  status(state.profile?'Editing your private draft.':'Save a draft to pick up here on another browser with the same Oyster account.');
  return ()=>{disposed=true;if(dialog.open)dialog.close();shell.remove();delete root.dataset.dirty};
};
