export const demo=[
"2026-12-05\ngallery 2400\nnotes 1800\nradio 20\nhelp 380\narchive 940",
"2026-12-06\nnotes 500\ngallery 5700\nhelp 690\nradio 470\nsearch 12"
]
export function parse(text){
 if(typeof text!=='string'||text.length>8192)throw Error('Use up to 8,192 characters.')
 const [day,...lines]=text.trim().split(/\r?\n/)
 if(!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)throw Error('Start with a UTC date such as 2026-12-05.')
 if(!lines.length||lines.length>128)throw Error('Add 1 to 128 lines after the date.')
 const services=new Map(), estimates=new Map()
 lines.forEach((line,i)=>{
  const match=/^([a-z][a-z0-9-]{0,19})\s+(\?|~?(?:0|[1-9][0-9]{0,11}))$/.exec(line.trim())
  if(!match)throw Error('Line '+(i+2)+' needs a short lower-case alias and a whole count such as gallery 2400, ~2400 for an estimate or ? for a gap.')
  if(services.has(match[1]))throw Error('Line '+(i+2)+' repeats an alias. Combine its counts.')
  const [,id,value]=match
  if(value.startsWith('~')) estimates.set(id,Number(value.slice(1)))
  services.set(id,value==='?'||estimates.has(id)?null:Number(value))
 })
 return {day,services,estimates}
}
export function compare(before,after){
 const checked=(s,label)=>{try{return parse(s)}catch(e){throw Error(label+' • '+e.message)}}
 const a=checked(before,'Earlier'),b=checked(after,'Later')
 if(a.day>=b.day)throw Error('Put the earlier UTC date first. Use two distinct days.')
 const changes=[],unknown=[]
 let first=0,last=0
 for(const id of new Set([...a.services.keys(),...b.services.keys()])){
  const x=a.services.get(id),y=b.services.get(id)
  if(x==null||y==null){unknown.push({id,earlier:x??null,later:y??null,earlierEstimate:a.estimates.get(id)??null,laterEstimate:b.estimates.get(id)??null});continue}
  first+=x;last+=y;changes.push({id,earlier:x,later:y,delta:y-x})
 }
 changes.sort((x,y)=>Math.abs(y.delta)-Math.abs(x.delta)||(x.id<y.id?-1:1))
 return {earlier:a.day,later:b.day,comparable:changes.length,first:changes.length?first:null,last:changes.length?last:null,delta:changes.length?last-first:null,changes,unknown}
}
