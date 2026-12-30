import {imageSource} from '../media.js'
// Linkarooie reader adapted from creator-hub-showcase eb7bc265 (MIT).
// Only trusted, fixed SVG glyphs are parsed. Profile values are plain text.
import {icon,iconNames,groupNames,groupIcons,profileFields} from './profile.ts'
import {achievementDateLabel} from './achievement-date.mjs'
import styles from './style.css'
import {profileShare} from './profile-share.mjs'

const published = items => items.filter(item => item.status === 'published')
const destinations = profileFields.filter(f=>!f.image && f.key!=='handle').concat({key:'bluesky',label:'Bluesky'})
const imageFields = [{key:'avatar',label:'Portrait'},{key:'banner',label:'Banner'},{key:'shareImage',label:'Share image'}]
function address(input){
  try {
    const dest=new URL(input)
    if(dest.protocol==='https:' && !dest.username && !dest.password && dest.href.length<=2048) return dest
  } catch {}
}
function add(parent,tag,cls,text){
  const el=document.createElement(tag)
  if(cls)el.className='lkr-'+cls
  if(text!==undefined)el.textContent=text
  parent.append(el)
  return el
}
function glyph(el,value){
  const key=[...iconNames,'arrow','pin'].includes(value)?value:'link'
  const template=document.createElement('template')
  template.innerHTML=icon(key)
  el.append(template.content)
}
function button(parent,cls,text,action){
  const el=add(parent,'button',cls,text)
  el.type='button'
  el.onclick=action
  return el
}
function heading(parent,title,name,total){
  const h=add(parent,'h2','heading')
  if(name)glyph(h,name)
  add(h,'span','',title)
  if(total)add(h,'small','',String(total).padStart(2,'0'))
  return h
}
const fold=text=>text.normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase()
const initials=text=>text.trim().split(/\s+/u).slice(0,2).map(word=>Array.from(word)[0]||'').join('').toLocaleUpperCase()
const groups=[...groupNames,'Other links']
const groupOf=card=>groupNames.includes(card.group)?card.group:'Other links'
const themeKey='linkarooie:reader-theme'
let readingTheme,memberStorage=false,pending=Promise.resolve(),revision=null
const validTheme=value=>value==='dark'||value==='light'
try{
  const stored=localStorage.getItem(themeKey)
  if(validTheme(stored))readingTheme=stored
}catch{memberStorage=true}
window.mountReader=(root,profile,openBook,dirty,{publishedSnapshot=false}={})=>{
  const {config}=profile
  const cards=published(profile.cards), tags=published(profile.tags), achievements=published(profile.achievements)
  const featured=cards.filter(c=>c.pinned).slice(0,8)
  root.replaceChildren()
  root.classList.add('lk-reader')
  root.dataset.layout=config.layout
  const style=add(root,'style','',styles)
  const wrap=add(root,'div','wrap')
  const toolbar=add(wrap,'div','toolbar')
  const message=add(toolbar,'output','theme-note')
  message.setAttribute('role','status')
  const resetTheme=button(toolbar,'','Use profile theme',()=>changeTheme(undefined))
  const toggle=button(toolbar,'theme','Dark theme',()=>changeTheme(root.dataset.theme==='midnight'?'light':'dark'))
  function applyTheme(){
    const dark=readingTheme?readingTheme==='dark':config.theme==='midnight'
    root.dataset.theme=dark?'midnight':'daylight'
    toggle.setAttribute('aria-pressed',String(dark))
    toggle.title=dark?'Switch to light theme':'Switch to dark theme'
    resetTheme.hidden=!readingTheme
  }
  function changeTheme(next){
    readingTheme=next
    applyTheme()
    if(!next)toggle.focus()
    message.textContent=''
    if(!memberStorage){
      try{
        if(next)localStorage.setItem(themeKey,next)
        else localStorage.removeItem(themeKey)
        return
      }catch{memberStorage=true}
    }
    message.textContent='Saving…'
    pending=pending.then(async()=>{
      const saved=await window.readerPreference(next?'write':'reset',revision,next)
      revision=next?saved.revision:null
      message.textContent=''
    }).catch(()=>{message.textContent='Could not save this preference. Reopen the reader to check.'})
  }
  applyTheme()
  if(memberStorage&&window.readerPreference){
    toggle.disabled=resetTheme.disabled=true
    pending=pending.then(async()=>{
      const stored=await window.readerPreference('read')
      revision=stored?.revision??null
      readingTheme=validTheme(stored?.value)?stored.value:undefined
      applyTheme()
    }).catch(()=>{message.textContent='Saved theme unavailable.'})
    .finally(()=>{toggle.disabled=resetTheme.disabled=false})
  }
  function picture(parent,key,label){
    const img=add(parent,'img',key)
    img.alt=label
    img.src=imageSource(profile.media[key])
    img.onerror=()=>img.replaceWith(document.createTextNode('Image unavailable'))
    return img
  }
  if(profile.media?.banner)picture(wrap,'banner','')
  const hero=add(wrap,'section','id')
  const avatar=profile.media?.avatar?picture(hero,'avatar',''):add(hero,'span','mark',initials(config.title))
  avatar.setAttribute('aria-hidden','true')
  const identity=add(hero,'div')
  if(config.handle)add(identity,'p','handle','@'+config.handle).dataset.readerHandle=''
  add(identity,'h1','name',config.title).dataset.readerTitle=''
  if(config.intro)add(wrap,'p','bio',config.intro)
  if(publishedSnapshot && typeof PROFILE_DESKTOP==='string'){
    profileShare(wrap,PROFILE_DESKTOP,config,window.copyProfileAddress)
  }
  if(profile.media?.shareImage){
    const preview=add(wrap,'details','social-preview')
    add(preview,'summary','','Social preview')
    picture(preview,'shareImage','Social preview for '+config.title)
  }
  const social=add(wrap,'div','social')
  const hint=add(wrap,'p','summary')
  const detail=add(wrap,'section','detail')
  detail.dataset.readerDetail=''
  detail.hidden=true
  let opener,epoch=0
  function close(restore=true){
    epoch++
    detail.hidden=true
    detail.replaceChildren()
    if(restore && opener?.isConnected)opener.focus()
    opener=undefined
  }
  function inspect(origin,dest,title,description=''){
    close(false)
    opener=origin
    const token=epoch
    const target=origin.closest('h3')||origin.closest('.lkr-pair')||origin
    target.insertAdjacentElement('afterend',detail)
    detail.hidden=false
    heading(detail,title,'link')
    add(detail,'p','description',description||'Preview the address without leaving Oyster.')
    const url=add(detail,'textarea')
    url.readOnly=true
    url.value=dest.href
    url.setAttribute('aria-label','Destination address')
    const copy=button(detail,'','Copy address',async()=>{
      copy.disabled=true
      try{
        await navigator.clipboard.writeText(dest.href)
        if(token===epoch)status.textContent='Address copied.'
      }catch{
        if(token===epoch){
          url.focus()
          url.select()
          status.textContent='The address is selected. Use Copy on your device.'
        }
      }finally{copy.disabled=false}
    })
    copy.dataset.readerCopy=''
    const back=button(detail,'','Close preview',()=>close())
    back.dataset.readerBack=''
    const status=add(detail,'output')
    status.setAttribute('role','status')
    copy.focus({preventScroll:true})
    detail.scrollIntoView({block:'nearest'})
  }
  // Only member-visible snapshots offer navigation. No requests on render.
  function destination(parent,cls,text,dest,social=false){
    const anchor=add(parent,'a',cls,text)
    anchor.href=dest.href
    anchor.target='_blank'
    anchor.rel=(social?'me ':'')+'noopener noreferrer'
    anchor.referrerPolicy='no-referrer'
    anchor.dataset.readerOpen=''
    return anchor
  }
  function previewButton(parent,text,dest,description,secondary){
    const b=button(parent,secondary?'preview':'',secondary?'Preview':text,()=>inspect(b,dest,text,description))
    b.dataset.readerPreview=''
    b.setAttribute('aria-label','Preview '+text+' at '+dest.hostname)
    if(!secondary)glyph(b,'arrow')
    return b
  }
  function link(parent,text,input,description,kind){
    const dest=address(input)
    if(!dest)return
    if(!publishedSnapshot||kind==='image')return previewButton(parent,text,dest,description,false)
    const pair=add(parent,'span','pair')
    const anchor=destination(pair,'visit',text,dest,kind==='social')
    glyph(anchor,'arrow')
    previewButton(pair,text,dest,description,true)
    return anchor
  }
  for(const {key,label} of destinations)link(social,label,config[key],undefined,'social')
  const images=imageFields.filter(({key})=>address(config[key]))
  for(const {key,label} of images)link(social,label+' address',config[key],'External images stay off in Oyster.','image')
  social.hidden=!social.children.length
  hint.textContent=images.length?'Preview and copy addresses here. External images stay off.':'Select a link to preview or copy its address.'
  if(publishedSnapshot)hint.textContent='Links open in a new tab. Choose Preview to check or copy an address.'+(images.length?' Remote pictures stay off.':'')
  hint.hidden=social.hidden && !cards.length
  const bay=add(wrap,'div','bay')
  bay.hidden=!cards.length
  const search=add(add(bay,'label','','Find a link'),'input')
  search.type='search'
  search.placeholder='Title, description or website'
  search.autocomplete='off'
  search.dataset.readerSearch=''
  const filter=add(add(bay,'label','','Collection'),'select')
  filter.dataset.readerFilter=''
  for(const name of ['All links',...(featured.length?['Featured']:[]),...groups.filter(name=>cards.some(c=>groupOf(c)===name))]){
    const option=add(filter,'option','',name)
    option.value=name==='All links'?'':name
  }
  const reset=button(bay,'','Clear',()=>{
    filter.value=''
    search.value=''
    refresh()
    search.focus()
  })
  reset.dataset.readerClear=''
  detail.onkeydown=event=>{
    if(event.key==='Escape'&&!event.defaultPrevented){
      event.preventDefault()
      event.stopPropagation()
      close()
    }
  }
  const count=add(wrap,'p','summary')
  count.setAttribute('role','status')
  count.hidden=!cards.length
  const jumps=add(wrap,'nav','jumps')
  jumps.setAttribute('aria-label','Explore this profile')
  let releaseNote
  if(openBook){
    const actions=add(wrap,'nav','jumps')
    actions.setAttribute('aria-label','Postcards')
    button(actions,'','Leave a postcard',()=>openBook('write'))
    button(actions,'','See approved postcards',()=>openBook('book'))
    // Original handoff from creator-hub-showcase eb7bc26, browser/creator-profile.ts.
    const topics=new Set(cards.filter(c=>!c.provider).map(c=>c.title.trim()).filter(t=>t&&t.length<=100))
    if(topics.size){
      const panel=add(wrap,'details','piece')
      add(panel,'summary','','Write about a piece')
      add(panel,'p','','Pick something that caught your eye. Download your note to keep it. Nothing is sent.')
      const piece=add(add(panel,'label','','Piece'),'select')
      for(const title of topics)piece.add(new Option(title,title))
      const note=add(add(panel,'label','','Your note'),'textarea')
      note.rows=3
      note.autocomplete='off'
      const feedback=add(panel,'output')
      feedback.setAttribute('role','status')
      const message=()=>piece.value+' — '+note.value.trim()
      let saved='',busy=false
      const changed=()=>Boolean(note.value.trim())&&message()!==saved
      const warn=event=>{if(changed()){event.preventDefault();event.returnValue=''}}
      window.addEventListener('beforeunload',warn)
      releaseNote=()=>window.removeEventListener('beforeunload',warn)
      const update=()=>{
        const left=160-message().length
        feedback.textContent=left<0?'Shorten your note by '+(-left)+' characters.':left+' characters left on the postcard.'
        save.disabled=busy||left<0||!note.value.trim()
        dirty(changed())
      }
      const save=button(panel,'','Download postcard draft',async()=>{
        if(save.disabled)return
        const text=message()
        const draft={format:'mara.postcard',version:1,message:text,alias:'',photo:null,fill:false,position:50}
        busy=true
        update()
        let result
        try{
          await window.saveToHost('mara-postcard.json',new Blob([JSON.stringify(draft)],{type:'application/json'}))
          saved=text
          result='Draft downloaded. Nothing was sent.'
        }catch{result='Could not save the draft. Keep the note open and try again.'}
        busy=false
        if(!panel.isConnected)return
        update()
        if(text===message())feedback.textContent=result
      })
      piece.onchange=note.oninput=update
      add(panel,'p','','In the guestbook, choose Keep editing on another device and open your file. You can add a photo and save the finished card without sending it.')
      button(panel,'','Add a photo in the guestbook',()=>openBook('write'))
      update()
    }
  }
  const results=add(wrap,'div')
  function cardSection(name,items,pick=false){
    if(!items.length)return
    const section=add(results,'section')
    if(pick)section.dataset.readerFeatured=''
    else section.dataset.readerGroup=name
    const title=heading(section,name,groupIcons[name],items.length)
    title.tabIndex=-1
    button(jumps,'',name,()=>{
      title.focus({preventScroll:true})
      title.scrollIntoView({block:'start'})
    })
    const rows=add(section,'div','items')
    for(const card of items){
      const dest=address(card.url)
      const article=add(rows,'article')
      article.dataset.galleryId=card.id
      article.dataset.galleryItem=''
      const outgoing=dest&&publishedSnapshot
      const row=outgoing?destination(article,'row','',dest):dest?button(article,'row',undefined,()=>inspect(row,dest,card.title,card.description)):add(article,'div','row')
      if(outgoing){
        article.classList.add('lkr-card-link')
        previewButton(article,card.title,dest,card.description,true)
      }else if(dest){
        row.dataset.readerPreview=''
        row.setAttribute('aria-label','Preview '+card.title+' at '+dest.hostname)
      }
      glyph(add(row,'span','icon'),card.icon)
      const body=add(row,'span','stack')
      add(body,'span','label',card.title)
      if(card.description)add(body,'span','description',card.description)
      add(body,'span','domain',dest?.hostname||'No destination')
      const end=add(row,'span','end')
      if(pick)add(end,'span','',String(featured.indexOf(card)+1).padStart(2,'0'))
      if(dest)glyph(end,'arrow')
    }
  }
  function refresh(){
    close(false)
    jumps.replaceChildren()
    results.replaceChildren()
    const term=fold(search.value.trim()), choice=filter.value
    const matches=cards.filter(c=>(!choice || (choice==='Featured'?featured.includes(c):groupOf(c)===choice)) &&
      fold([c.title,c.description,c.url,groupOf(c)].join(' ')).includes(term))
    reset.disabled=!choice&&!term
    count.textContent=reset.disabled?'':matches.length+' of '+cards.length+' '+(cards.length===1?'item':'items')+' shown'
    jumps.hidden=!matches.length
    if(!matches.length)add(results,'p','empty',cards.length?'No links match. Clear the filters to see everything.':'No links published yet.')
    if(!choice||choice==='Featured')cardSection('Featured',featured.filter(c=>matches.includes(c)),true)
    if(choice!=='Featured')for(const name of groups)cardSection(name,matches.filter(c=>groupOf(c)===name))
  }
  search.oninput=filter.onchange=refresh
  refresh()
  if(tags.length){
    heading(wrap,'Tags')
    const list=add(wrap,'div','tags')
    for(const tag of tags){
      if(!tag.description&&!tag.citationURL&&!tag.relatedURL){
        add(list,'span','tag',tag.label).dataset.readerTag=tag.id
        continue
      }
      const entry=add(list,'details','tag')
      entry.dataset.readerTag=tag.id
      add(entry,'summary','',tag.label)
      const block=add(entry,'div','context')
      if(tag.description)add(block,'p','description',tag.description)
      link(block,'Source · '+(tag.citationLabel||address(tag.citationURL)?.hostname),tag.citationURL)
      link(block,'Related work · '+(tag.relatedLabel||address(tag.relatedURL)?.hostname),tag.relatedURL)
    }
  }
  if(achievements.length){
    heading(wrap,'Milestones & credits')
    const list=add(wrap,'ol','milestones')
    for(const item of achievements){
      const row=add(list,'li','milestone')
      row.dataset.readerAchievement=item.id
      glyph(add(row,'span','icon'),item.icon)
      const text=add(row,'div','stack')
      const label=achievementDateLabel(item.date)
      if(label)add(text,'span','date',label)
      const title=add(text,'h3','label')
      if(!link(title,item.title,item.url,item.description))title.textContent=item.title
      if(item.description)add(text,'p','description',item.description)
    }
  }
  return ()=>{
    epoch++
    opener=undefined
    releaseNote?.()
    if(style.parentNode!==root)return
    root.replaceChildren()
    root.classList.remove('lk-reader')
    delete root.dataset.theme
    delete root.dataset.layout
  }
}
