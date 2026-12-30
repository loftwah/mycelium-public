const formatFiles=/*variants*/
let installedFormats=new Set(),activeImageRead
function formatPicker(parent,x,img,status,original,source,ticket){
 const choices=formatFiles.filter(f=>f.id===x.assetId)
 const label=node(parent,'label','Image format')
 label.style.cssText='display:grid;gap:6px;margin:8px 0;font-size:14px;font-weight:650'
 const select=node(label,'select')
 select.id='artwork-format'
 select.style.cssText='width:100%;min-width:0;min-height:44px;background:var(--color-background,#191c22);color:inherit;border:1px solid currentColor;border-radius:6px;padding:6px 9px;font-size:16px'
 node(select,'option',x.full?'Original':'Preview').value='0'
 for(const file of choices){
  const v=x.formats[file.slot-1]
  const text=[v.label,v.width&&v.height?v.width+' × '+v.height:null,file.ext.toUpperCase()].filter(Boolean).join(' · ')
  const opt=node(select,'option',text)
  opt.value=String(file.slot)
  opt.disabled=!installedFormats.has(file.sha)
  if(opt.disabled)opt.textContent+=' · Not installed'
 }
 if(choices.length)parent.insertBefore(label,img)
 else label.remove()
 const retry=node(parent,'button','Retry image')
 retry.type='button'
 retry.id='retry-image'
 retry.hidden=true
 retry.onclick=()=>choose()
 status.after(retry)
 const info=node(parent,'p')
 info.style.cssText='overflow-wrap:anywhere;font:12px/1.5 monospace'
 status.after(info)
 status.setAttribute('role','status')
 let job,url
 async function choose(){
  job?.abort()
  job=activeImageRead=new AbortController()
  retry.hidden=true
  const signal=job.signal
  const active=()=>view===ticket&&dlg.open&&!signal.aborted
  const file=choices.find(f=>String(f.slot)===select.value)
  const verify=x.previewFile?()=>readArchiveFile(x.previewFile,signal):file?()=>readArchiveFile(file,signal):x.archiveFile?()=>archiveBlob(x,signal):original
  const filename=x.assetId+(file?'-'+file.slot+'.'+file.ext:'.'+source.split('.').pop())
  if(url){URL.revokeObjectURL(url);urls.delete(url)}
  img.hidden=true
  img.removeAttribute('src')
  save.disabled=true
  save.onclick=null
  save.textContent=file||x.full?'Save image':'Save preview'
  status.textContent='Checking image…'
  info.textContent=message.textContent=''
  try{
   if(file&&!installedFormats.has(file.sha))throw Error()
   const blob=await verify()
   if(!active())return
   url=URL.createObjectURL(blob);urls.add(url);img.src=url
   await img.decode()
   if(!active())return
   img.hidden=false
   const kind=file?x.formats[file.slot-1].label:x.full?'Original':'Preview'
   status.textContent=kind+' · SHA-256 matches '+(file||x.full?'the source file':'this snapshot')
   info.textContent=filename+' · '+img.naturalWidth+' × '+img.naturalHeight+' · '+blob.size.toLocaleString()+' bytes'
   if(file)info.textContent+=' · SHA-256 '+file.sha
   save.disabled=false
   save.onclick=async()=>{
    save.disabled=true
    try{
     const checked=await verify()
     if(!active())return
     await window.saveToHost(filename,checked)
     if(active())message.textContent='Check Downloads for the verified file.'
    }catch(error){
     if(active())message.textContent=transientRead(error)?'Download interrupted. Choose Save image to try again.':'Could not verify or save this file.'
    }
    finally{if(active())save.disabled=false}
   }
  }catch(error){
   if(!active())return
   retry.hidden=!transientRead(error)
   status.textContent=retry.hidden?'File check failed. Preview and download are unavailable.':'Image interrupted. Retry to load the selected file.'
  }
 }
 select.onchange=choose
 choose()
}
