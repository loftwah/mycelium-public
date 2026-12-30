// Imported only by the offline test. These fictional records have no public source.
module.exports=(records,stage)=>{
 if(!['before','after'].includes(stage))throw Error('Unknown fixture')
 const retired=[]
 for(const id of ['removed','revision','credit','stable']){
  const assetId='fixture-'+id
  if(stage==='after'&&id==='removed'){retired.push(assetId);continue}
  const changed=stage==='after'&&id==='revision',credit=stage==='after'&&id==='credit'
  records.push({assetId,title:'Fictional test · '+id,project:'fixture',category:'posters',tags:['fixture'],subjectTags:['fixture'],description:'Fictional test item',alt:'Local revision test',credit:credit?'Sample B':'Sample A',reviewedAt:changed?'2026-12-22':'2026-12-21',original:null,formats:[],versions:[],thumbnailUrl:'',previewUrl:'',shareUrl:'',lettering:'',revisionSource:JSON.stringify([null,null,null,'',changed?'2026-12-22':'2026-12-21'])})
  if(id==='removed'){
   const url='./fixture-pixel.png'
   const sha256=require('node:crypto').createHash('sha256').update(module.exports.pixel).digest('hex')
   Object.assign(records.at(-1),{full:url,thumb:url,thumbHash:sha256,previewUrl:url,thumbnailUrl:url,original:{url,sha256,version:'test-01',width:1,height:1},revisionSource:JSON.stringify([sha256,'test-01',url,url,'2026-12-21'])})
  }
 }
 return retired
}

// A fixed transparent one-pixel PNG for local transfer tests only.
module.exports.pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDv+GAAAAABJRU5ErkJggg==','base64')
