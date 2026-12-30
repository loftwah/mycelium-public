// Head-only adaptation of Link Check src/inspection.ts (MIT), 9231bed.
import {Parser} from 'htmlparser2'
const clean=s=>String(s??'').replace(/\s+/g,' ').trim().slice(0,2048)
function imageValid(url){
  if(!/^https:\/\/[^/]/i.test(url) || /[\s\\]/.test(url))return false
  try{const u=new URL(url);return Boolean(u.hostname&&!u.username&&!u.password)}catch{return false}
}
// Never echo a rejected address or include signed parameters in a saved report.
function publicImage(address) {
 if (!address) return ''
 if (!imageValid(address)) return '[address withheld]'
 return address.split(/[?#]/, 1)[0]
}
export function inspect(html){
 if(typeof html!=='string'||html.length>32000||!html.trim())throw Error('Paste up to 32,000 characters from a public page head.')
 const values=new Map,problems=[];let closed=false,title=null,skip=0
 const push=(key,value)=>{if(!values.has(key))values.set(key,[]);values.get(key).push(clean(value))}
 const ignored=['template','noscript','svg','math']
 new Parser({
  onopentag(name,a){
   if(closed)return
   if(ignored.includes(name))skip++
   if(skip)return
   if(name==='body')closed=true
   if(name==='title')title=''
   if(name==='meta'){
    const key=clean(a.property||a.name).toLowerCase()
    if(['description','og:title','og:image','og:image:url','og:image:alt','og:description','twitter:title','twitter:image'].includes(key))push(key==='og:image:url'?'og:image':key,a.content)
   }
  },
  ontext(text){if(!skip&&title!==null&&!closed)title+=text},
  onclosetag(name){
    if(ignored.includes(name)&&skip){skip--;return}
    if(skip||closed)return
    if(name==='title'&&title!==null){push('title',title);title=null}
    if(name==='head')closed=true
  }
 },{decodeEntities:true}).end(html)
 if(!values.size)throw Error('Paste title or social meta tags. A web address alone won’t work.')
 const read=key=>values.get(key)?.[0]||''
 for(const key of ['title','og:title','description','og:description','twitter:title','twitter:image']){
   const n=values.get(key)?.length||0
   if(n>1)problems.push('Keep one '+key+' tag. Found '+n+'.')
 }
 const page=read('title'),social=read('og:title'),image=read('og:image'),alternate=read('twitter:image')
 if(!page)problems.push('Add a title for the browser tab.')
 if(!social)problems.push('Add og:title so the share card has a headline.')
 if(!image)problems.push('Add og:image with the full HTTPS image address.')
 else if(!imageValid(image))problems.push('Replace og:image with a full HTTPS address without credentials.')
 else if(!read('og:image:alt'))problems.push('Describe the image in og:image:alt.')
 if(alternate&&!imageValid(alternate))problems.push('Replace twitter:image with a full HTTPS address without credentials.')
 if(!read('og:description')&&!read('description'))problems.push('Add a short description of the page.')
 if([image,alternate].some(x=>imageValid(x)&&/[?#]/.test(x)))problems.push('Image details after ? or # are hidden. Check the original address before sharing.')
 return {page,social,image:publicImage(image),alternate:publicImage(alternate),titleX:read('twitter:title'),description:read('og:description')||read('description'),problems}
}

// Include changed field names, never the previous page's values.
export function compareChecks(before,after){
 const fields={page:'tab title',social:'Open Graph title',description:'description',image:'image address',titleX:'X title',alternate:'X image'}
 const changes=Object.entries(fields).filter(([key])=>before[key]!==after[key]).map(([,label])=>label)
 const resolved=before.problems.filter(x=>!after.problems.includes(x)).length
 const added=after.problems.filter(x=>!before.problems.includes(x)).length
 return [changes.length?'Changed fields · '+changes.join(', ')+'.':'The preview fields match the first check.',
   'Warnings since the first check · '+resolved+' removed, '+added+' new.']
}
