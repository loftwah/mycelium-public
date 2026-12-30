"""Build Maestro Top Nine against the pinned public shell and existing Oyster SDK."""
import base64,hashlib,json,mimetypes,re,shutil,subprocess as sp,sys
from pathlib import Path as P

here=P(__file__).resolve().parent
t=here.parent
c=P(sys.argv[1]).resolve()
out=P(sys.argv[2]).resolve()
out.mkdir()
b=out/'client/bundle'
shutil.copytree(here/'shell',b)
shutil.copy(here/'manifest.json',b.parent/'package.json')
files=json.loads((here/'assets.json').read_text())
for name,digest in files.items():
    source=c/'public'/name
    if not source.resolve().is_relative_to(c/'public') or hashlib.sha256(source.read_bytes()).hexdigest()!=digest:
        raise ValueError(f'Check Maestro asset {name}')
    (b/name).parent.mkdir(parents=True,exist_ok=True)
    shutil.copy(source,b/name)
src=(c/'src/components/share-experiences/ShareExperience.astro').read_text().split('<script>')[-1].split('</script>')[0]
(out/'entry.ts').write_text(src.replace('../../',str(c/'src')+'/'))
sp.run(['node',here/'editor.mjs',c,out],check=True)
p=b/'bridge.js'
js=p.read_text()
for a in re.findall(r'"(/(?:brand|top-nine/covers)/[^"]{1,120}\.(?:png|jpg))"',js):
 js=js.replace('"'+a+'"','".'+a+'"')
bridge=(t/'input/bridge.js').read_text().replace('@fungi.computer/agar-browser','@fungi.computer/agar')
p.write_text(js)
p.write_text(re.sub(r'"\./((?:brand|top-nine/covers)/[^"]{1,120}\.(?:jpg|png))"',lambda m:'"data:'+mimetypes.guess_type(m[1])[0]+';base64,'+base64.b64encode((b/m[1]).read_bytes()).decode()+'"',p.read_text()))
# Preserve the existing poster workflow in a separate dialog.
n=t.parent.parent/'top-nine'
old=(n/'index.html').read_text()
html=old[old.index('<style>'):old.index('<script type="module"')].replace('body{',':host{')
legacy=(n/'src/nine.mjs').read_text().replace('document.getElementById','posterRoot.getElementById')
legacy=legacy[:legacy.index('if(parent!==window)import')]+"""window.posterHost.then(session=>{host=session}).catch(()=>{})\n"""+legacy[legacy.index("el('apply-list').onclick"):]
intro="""
const launch=document.createElement('button')
launch.type='button'
launch.textContent='Text poster'
launch.style.cssText='font:inherit;min-height:36px;padding:5px 8px'
document.querySelector('[data-experience] header nav')?.append(launch)
const modal=document.createElement('dialog')
modal.setAttribute('aria-label','Text poster')
modal.style.cssText='width:min(96vw,1200px);height:92vh;background:#e8ebf0;color:#171426;border:0;border-radius:12px;padding:14px;overflow:auto'
const back=document.createElement('button')
back.textContent='Back to pictures'
back.onclick=()=>modal.close()
const poster=document.createElement('div')
modal.append(back,poster)
document.body.append(modal)
const posterRoot=poster.attachShadow({mode:'open'})
launch.onclick=()=>modal.showModal()
const search=document.querySelector('[data-music-form]')
const notice=document.createElement('p')
notice.textContent='Live search needs access to Apple or Wikidata. You can add pictures from Photos without a connection.'
search.prepend(notice)
const toggle=document.querySelector('#theme-toggle')
if(toggle)toggle.addEventListener('click',()=>{const d=document.documentElement;d.dataset.theme=d.dataset.theme==='dark'?'light':'dark';toggle.setAttribute('aria-pressed',String(d.dataset.theme==='dark'));toggle.title='Switch to '+(d.dataset.theme==='dark'?'light':'dark')+' theme'})
posterRoot.innerHTML="""+json.dumps(html)+';\n'
oldJs=sp.check_output([t/'legacy/node_modules/.bin/esbuild','--bundle','--minify','--platform=browser','--format=iife'],input=(intro+legacy).encode(),cwd=n/'src').decode()
bridge=bridge.replace('connected.then(session=>','window.posterHost=connected;connected.then(session=>')
new=sp.check_output([t/'legacy/node_modules/.bin/esbuild','--bundle','--minify','--platform=browser','--format=iife'],input=bridge.encode(),cwd=t/'legacy').decode()
p.write_text(new+'\n'+p.read_text()+'\n'+oldJs)

for mode,sdk in [('legacy',t/'legacy'),('modern',t.parent.parent/'spin-draw')]:
    sp.run(['node',t/'authority/pack.mjs',b.parent,n/'src/backend',out/mode,sdk],check=True)
    receipt=json.loads((out/mode/'receipt.json').read_bytes())
    if receipt['capabilities'] or receipt['api']!={'rank':'read'}:
        raise ValueError('Unexpected change in authority')
