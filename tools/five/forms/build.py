"""Embed the release's own static fonts for repeated in-tab PDF opens."""
from delivery import adapt
import base64, hashlib, json, shutil, subprocess, sys
from pathlib import Path

here = Path(__file__).resolve().parents[1]
src, out = (Path(a).resolve() for a in sys.argv[1:])
project = out.with_name(out.name + '-source')
shutil.copytree(src / 'projects/paperwork', project)
root = project / 'bundle'
entry = root / 'assets/index-DTp8k685.js'
original = json.loads((here / 'input/input.json').read_bytes())['files']

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

fonts = {}
for path in [root / 'fonts/SpaceGrotesk.ttf', *sorted((root / 'pdf-assets/standard_fonts').glob('*.ttf'))]:
    relative = path.relative_to(root).as_posix()
    if digest(path) != original['projects/paperwork/bundle/' + relative]:
        raise ValueError('Unexpected font ' + relative)
    fonts[relative] = base64.b64encode(path.read_bytes()).decode('ascii')
if len(fonts) != 5 or digest(entry) != original['projects/paperwork/bundle/assets/' + entry.name]:
    raise ValueError('Review new Paperwork inputs before adapting')

code = entry.read_text()
# PDF.js can issue its own worker or XHR request. Resolve its known font
# assets before the transport choice, preserving the original fallback.
for before, after in [
    ('useSystemFonts:!1,stopAtErrors:!0,cMapUrl:', 'useWorkerFetch:!1,useSystemFonts:!1,stopAtErrors:!0,cMapUrl:'),
    ('async _fetch(e,t){let n=await He(e,', 'async _fetch(e,t){const font=paperworkFont(e);if(font)return font;let n=await He(e,'),
    ('await fetch(`./fonts/SpaceGrotesk.ttf`)', 'await paperworkResource(`./fonts/SpaceGrotesk.ttf`)'),
]:
    if code.count(before) != 1:
        raise ValueError('Review the PDF font loader')
    code = code.replace(before, after)
prefix = '''
const paperworkFonts = new Map(Object.entries(FONT_DATA).map(([key,value])=>
  [new URL(key,document.baseURI).href,value]));
function paperworkFont(path){
  const encoded=paperworkFonts.get(new URL(path,document.baseURI).href);
  if(!encoded)return null;
  return Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
}
async function paperworkResource(path){
  const bytes=paperworkFont(path);
  if(!bytes)return fetch(path);
  return new Response(bytes,{headers:{"Content-Type":"font/ttf"}});
}
'''.replace('FONT_DATA', json.dumps(fonts, separators=(',', ':')))
# Original fictional examples from app-composer-paperwork c8a652d.
# Bundle bytes in the client because the host does not serve these PDF paths.
folder = here / 'forms'
examples = {}
for line in (folder / 'samples.sha256').read_text().splitlines():
    expected, file = line.split()
    path = folder / file
    if digest(path) != expected:
        raise ValueError('Unexpected example ' + file)
    examples['./examples/' + path.name] = base64.b64encode(path.read_bytes()).decode('ascii')
if len(examples) != 6:
    raise ValueError('Expected all six original PDFs')
for file in ['examples/demo-signature-transparent.png', 'examples/fictional-signature.png', 'help.html', 'help.css']:
    if digest(root / file) != original['projects/paperwork/bundle/' + file]:
        raise ValueError('Unexpected guide asset ' + file)
    if file.endswith('.png'):
        examples['./' + file] = base64.b64encode((root / file).read_bytes()).decode('ascii')
guide = (root / 'help.html').read_text()
body = guide[guide.index('<main>'):guide.index('</main>') + 7]
if '<script' in body or 'id="garden"' not in body:
    raise ValueError('Review original guide markup')
style = (root / 'help.css').read_text().replace('body {', ':host {')
style = style.replace('url("./fonts/SpaceGrotesk.ttf")', 'url("data:font/ttf;base64,' + fonts['fonts/SpaceGrotesk.ttf'] + '")')
source = 'let e=await fetch(r);if(!e.ok)throw Error(`Sample unavailable.`);'
if code.count(source) != 1 or 'function BB(e)' not in code or 'async function WB(' not in code:
    raise ValueError('Review the sample loader and replacement guard')
code = code.replace(source, 'let e=new Response(guideFile(r));')
prefix += 'const paperworkExamples=' + json.dumps(examples, sort_keys=True) + ';\n'
# Resolve the very same PDF.js fallback module while the release is online.
# Let PDF.js still attempt its dedicated worker before using the module cache.
worker = 'pdf.worker.min-CIqJB0yW.mjs'
if digest(entry.parent / worker) != original['projects/paperwork/bundle/assets/' + worker]:
    raise ValueError('Review PDF worker changes')
prefix = ('import {WorkerMessageHandler as packagedReader} from "./' + worker + '";\n'
          'if(globalThis.pdfjsWorker?.WorkerMessageHandler===packagedReader) delete globalThis.pdfjsWorker;\n') + prefix
# Keep the guide illustrations available after a disconnect.
for name in ['garden-boxes.png', 'garden-stamp.png', 'paper-bench-motion-20261114.webp','press-20261024.webp']:
    path = root / 'artwork' / name
    if digest(path) != original['projects/paperwork/bundle/artwork/' + name]:
        raise ValueError('Review illustration ' + name)
    encoded = base64.b64encode(path.read_bytes()).decode('ascii')
    body = body.replace('/artwork/' + name, 'data:image/' + path.suffix[1:] + ';base64,' + encoded)
prefix += 'const paperworkGuide=' + json.dumps({'html':body,'css':style}) + ';\n'
entry.write_text(prefix + (folder / 'guide.js').read_text() + '\n' + adapt(code) + '\nmountPaperworkGuide();\n')
(project / 'changed.sha256').write_text(f'{digest(entry)}  bundle/assets/{entry.name}\n')
subprocess.run(['node',here/'rebuild.mjs','paperwork',project,out,here/'legacy',here.parents[1]/'spin-draw'],check=True)
