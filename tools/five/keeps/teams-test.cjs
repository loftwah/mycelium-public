const fs=require('node:fs'),assert=require('node:assert/strict')
// Supply an authenticated Playwright page and its installed Spin frame for
// each fresh client. The phone client must accept touch events.
module.exports=async function testTeams({open,tag,readOrderFile,orderText,splitTeams}){
const names=['Ada','Pia','Ty','Kay','Max'],teams=['Blue','Gold']
const sel=n=>'[data-order-'+n+']'
async function client(phone){
 const {page,f}=await open(phone)
 page.setDefaultTimeout(14000)
 const el=n=>f.locator(sel(n)),click=n=>phone?el(n).tap():el(n).press('Enter')
 const save=async(n,file)=>{
  const [d]=await Promise.all([page.waitForEvent('download'),click(n)])
  assert.equal(d.suggestedFilename(),file)
  await d.saveAs(tag+'-'+file)
  return fs.readFileSync(tag+'-'+file,'utf8')
 }
 const shot=label=>page.screenshot({path:tag+'-'+label+'.jpg'})
 await click('open')
 return {page,f,el,click,save,shot}
}
 const read=s=>readOrderFile(new File([s],'draw.json'))
 let x
 try{
 x=await client(false)
 const {click,el,save}=x
 await el('list').fill('Ada\nada')
 assert(await el('start').isDisabled())
 await el('list').fill(names.join('\n'))
 await click('split')
 await el('names').fill('Blue\nBlue')
 assert(await el('start').isDisabled())
 await el('names').fill(teams.join('\n'))
 await click('start')
 await click('next')
 await x.f.waitForSelector(sel('save')+':enabled')
 const first=await el('result').innerText()
 assert(first.endsWith('→ Blue'))
 await click('close');await click('open')
 assert.equal(await el('result').innerText(),first)
 console.log('PASS duplicate players and teams rejected, one pick after reopening')
 await x.shot('partial')
 await click('manage')
 const backup=await save('backup','spin-draw.json'),roster=await save('roster','spin-roster.json')
 const draw=await read(backup)
 assert.equal(draw.picks.length,1)
 assert.deepEqual(draw.entries,names);assert.deepEqual(draw.teams,teams)
 assert.deepEqual(await read(roster),{...draw,picks:[]})
 console.log('PASS progress and roster opened by Maestro, only progress has a pick')
 await click('file-close')
 await click('edit')
 const decide=async yes=>{
  const event=x.page.waitForEvent('dialog').then(d=>yes?d.accept():d.dismiss())
  await Promise.all([event,click('forget')])
 }
 await decide(false)
 assert.equal(await el('list').inputValue(),names.join('\n'))
 await decide(true)
 await x.f.waitForFunction(()=>!document.querySelector('[data-order-list]').value)
 assert(await el('forget').isHidden())
 assert.equal(await el('groups').textContent(),'')
 assert.equal(await el('result').textContent(),'')
 await x.shot('cleared')
 await click('manage');assert(await el('export').isHidden())
 console.log('PASS cancel preserved all names, confirm cleared teams and previous export')
 await x.page.close()
 x=await client(true)
 const y=x.el,tap=x.click
 await tap('manage')
 const load=async text=>y('file').setInputFiles({name:'spin.json',mimeType:'application/json',buffer:Buffer.from(text)})
 await load(backup)
 await y('review').waitFor()
 await x.shot('review')
 await tap('accept')
 assert.equal(await y('result').innerText(),first)
 await tap('manage')
 await load(backup.replace('Kay','Jay'))
 await x.f.waitForFunction(()=>document.querySelector('[data-order-file-message]').textContent.includes('damaged'))
 assert(await y('accept').isHidden())
 await tap('file-close')
 assert.equal(await y('result').innerText(),first)
 console.log('PASS WebKit restored first pick, damaged import refused without replacement')
 await tap('view');await tap('all')
 await x.f.waitForFunction(()=>document.querySelector('[data-order-progress]').textContent.includes('Done'))
 await x.shot('final')
 const txt=await x.save('save','spin-teams.txt')
 await tap('manage')
 const [d]=await Promise.all([x.page.waitForEvent('download'),tap('backup')])
 const complete=await read(fs.readFileSync(await d.path()))
 assert.equal(complete.picks[0],draw.picks[0]);assert.equal(new Set(complete.picks).size,5)
 assert.deepEqual(splitTeams(complete).map(g=>g.members.length),[3,2])
 assert.equal(orderText(complete),txt)
 console.log('PASS each name once, 3 and 2, exact team text')
 await load(roster);await y('review').waitFor();await tap('accept')
 assert.match(await y('progress').innerText(),/^0 of 5/)
 console.log('PASS fresh roster resets picks')
 }catch(e){if(x&&!x.page.isClosed())await x.shot('fail');throw e}
 finally{if(x)await x.page.close()}
}
