export const sample={title:'After the rain',items:['Hot chips','Wet bitumen','A quiet train','Street lights','Open windows','Cold sheets','New leaves','Radio static','The long way home'],ink:'Ink'}
export function rank(title,items){
 const clean=(v,n,name)=>{
  if(typeof v!=='string'||!v.trim()||v.length>n||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(v))throw Error(name+' needs 1 to '+n+' printable characters.')
  return v.trim().normalize('NFC').replace(/\s+/g,' ')
 }
 title=clean(title,48,'Title')
 if(!Array.isArray(items)||items.length!==9)throw Error('Choose exactly nine favourites.')
 const labels=items.map((s,i)=>clean(s,36,'Place '+(i+1)))
 const alt=[title,...['Top row','Middle row','Bottom row'].map((row,k)=>row+' has '+labels.slice(3*k,3*k+3).map((s,i)=>'#'+(1+i+3*k)+' '+s).join(', '))].map(s=>/[.!?…]$/.test(s)?s:s+'.').join(' ')
 return {title,labels,alt}
}

export const themes = {
  'Live set': {
    title:'Last gig of summer', ink:'Flame',
    items:['Opener','Bass solo','Crowd chorus','Drum break','First request','Guest verse','Acoustic cut','Last song','Encore']
  },
  'Location scout': {
    title:'Nine shots before dark', ink:'Tide',
    items:['Station clock','Footbridge','Back stairs','Milk bar','Loading bay','Roof garden','Last ferry','Bike lights','Neon sign']
  }
}
