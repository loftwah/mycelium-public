// Keep the same ordering when a pin, a preview or a page change redraws the grid.
let shuffleSeed=''
const density=document.querySelector('[data-density]')
if(density){
 density.hidden=false
 density.setAttribute('aria-pressed','false')
 density.onclick=()=>{
  const enabled=grid.toggleAttribute('data-sheet-view')
  density.setAttribute('aria-pressed',String(enabled))
  layoutWall()
  density.textContent=enabled?'✓ Compact view':'Compact view'
 }
}
const shuffle=document.querySelector('.gallery-shuffle')
if(shuffle){
 const button=document.createElement('button')
 button.className=shuffle.className
 button.type='button'
 button.append(...shuffle.childNodes)
 shuffle.replaceWith(button)
 button.onclick=()=>{
  clearTimeout(timer)
  shuffleSeed=''
  form.elements.sort.value='random'
  form.querySelector('.gallery-filter-menu')?.removeAttribute('open')
  reset()
 }
}
