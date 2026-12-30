import { buildSync } from "../legacy/node_modules/esbuild/lib/main.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
const dir = import.meta.dirname;
const read = (file) => readFileSync(join(dir, file), "utf8");
function patch(source, from, to) {
  assert.equal(source.split(from).length, 2, from);
  return source.replace(from, () => to);
}
// Keep the original drawing, sequential decoding, credits and ZIP writer.
// Replace only the public website's network boundary with pinned release assets.
export function sheets(source) {
  const original = read("upstream/contact-sheet.ts");
  const helpers = read("upstream/share-artwork-package.ts").replace(
    "../../lib/launch-kit/archive.mjs",
    "./upstream/archive.mjs",
  );
  const start = original.indexOf("  const canvas =");
  assert(start > 0);
  let renderer = original.slice(start);
  renderer = patch(
    renderer,
    'const r = await request("/api/share-artwork-download?" + params);',
    "const r = await preview(params,signal);",
  );
  renderer = patch(
    renderer,
    "const bitmap = await createImageBitmap(",
    `
    if(await sha256Hex(bytes)!==expected.get(s.id))throw Error("Preview changed");
    signal.throwIfAborted();
    const bitmap = await createImageBitmap(`,
  );
  renderer = patch(
    renderer,
    "new URL(boardPath(ids), location.origin).href",
    "board.url",
  );
  renderer = patch(
    renderer,
    'schema: "maestro.contact-sheet/v1",',
    'schema: library ? "oyster.private-contact-sheet/v1" : "maestro.contact-sheet/v1", archive: board.file.catalogue,',
  );
  renderer = patch(
    renderer,
    '"Sources and full credits in credits.txt"',
    'library ? "Private copy · Check permitted uses in credits.txt" : "Archive copy · Sources and full credits in credits.txt"',
  );
  renderer = patch(
    renderer,
    '"Maestro   /   Share"',
    'library ? "Share   /   Private" : "Maestro   /   Share"',
  );
  renderer = patch(
    renderer,
    "s.credit, s.alt, s.canonical",
    "s.credit, s.alt, s.rights, s.canonical",
  );
  renderer = patch(
    renderer,
    " + link + ",
    ' + (link ?? "Private Oyster copy. Check each artwork’s permitted uses.") + ',
  );
  const code = buildSync({
    stdin: {
      loader: "ts",
      contents:
        read("private.ts") +
        "\n" +
        helpers +
        "\n" +
        patch(
          read("controls.ts"),
          'throw Error("Renderer missing")',
          renderer.trim().slice(0, -1),
        ),
      resolveDir: dir,
    },
    write: false,
    format: "iife",
    bundle: true,
    minify: true,
    target: "es2022",
  }).outputFiles[0].text;
  source = patch(
    source,
    "  function draw() {",
    code +
      "\n const sheet=window.installSheets({panel,get,items,check,ids:()=>ids.slice(),privateOptions:{nav,selected,library:()=>live,catalogue}});\n  function draw() {\n    sheet.reset();",
  );
  source = patch(
    source,
    '    get("export").hidden = false;',
    '    get("export").hidden = false;\n    sheet.update(info);',
  );
  return patch(
    source,
    "  panel.onclose = () => {",
    "  panel.onclose = () => {\n    sheet.reset();",
  );
}

// Keep this adapter out of older recovery packages.
export function privateWall(source) {
  source = patch(source, "function reset(){after=", "function reset(){clearTimeout(timer);timer=null;after=");
  source = patch(source, " const page=galleryPage(rows,[],filters)", ` if(scope.value==='liked'&&!shelf)filters.liked=true
 const page=galleryPage(rows,teamEdits,filters,new Set([...votes].filter(([,v])=>v.liked).map(([id])=>id)))`);
  source = patch(source, " grid.append(tile)", " reactionRow(tile,x)\n grid.append(tile)");
  source = patch(source, " readout.textContent=page.total?", " voteControls()\n readout.textContent=filters.liked&&!page.total&&!filters.query?'No matches. Like a piece in the archive or clear your filters.':page.total?");
  source=patch(source,' function open(x){',' function open(x,expandFeedback=false){')
  source=patch(source,'  show(review,x)\n  dlg.showModal();dlg.scrollTop=0','  show(review,x)\n  dlg.showModal();dlg.scrollTop=0\n  mountFeedback(review,x,expandFeedback);mountCuration(review,x)')
  const masonry = buildSync({stdin:{contents:read("upstream/masonry.ts"),loader:"ts"},write:false,target:"es2022"}).outputFiles[0].text;
  source = patch(source, "tile.removeAttribute('data-lead');", `tile.toggleAttribute('data-lead',!grid.childElementCount && !after && !shelf && !filters.liked && !filters.related && scope.value!=='live'
   && !q.value.trim() && !filters.project && !filters.category && filters.orientation==='any' && !filters.tag
   && ['featured','newest','random'].includes(filters.sort) && x.thumb && x.thumbnailSize?.width>x.thumbnailSize?.height);`);
  source = patch(source, " find('next').disabled", " renderEmpty(page,filters)\n layoutWall()\n updateView()\n find('next').disabled");
  source = patch(source, "   live.ready()", "   live.ready().then(readView)\n   loadVotes()");
  source = patch(source, "function render(){", masonry+feedbackPanel()+read("reaction-controls.js")+read("curation.js")+read("view.js")+read("browse.js") + "function render(){");
  source = patch(source, " params.set('after',after)\n", " params.set('after',after)\n setRelated(params)\n if(shuffleSeed)params.set('seed',shuffleSeed)\n");
  source = patch(source, " const filters=artworkFilters(params),words=filters.query.toLowerCase().split(/\\s+/)\n", " const filters=artworkFilters(params),words=filters.query.toLowerCase().split(/\\s+/)\n shuffleSeed=filters.seed\n");
  source = patch(source, " form.onsubmit=e=>{e.preventDefault();reset()}\n", " form.onsubmit=e=>{\n  e.preventDefault()\n  clearTimeout(timer)\n  form.querySelector('.gallery-filter-menu')?.removeAttribute('open')\n  reset()\n }\n");
  source = patch(
    source,
    "function render(){\n live?.update()",
    `function render(){
 live?.update()
 nav.dispatchEvent(new Event("shortlist-render"))`,
  );
  source = patch(
    source,
    "async function bytes(x,ticket,status){",
    "async function bytes(x,ticket,status,signal){",
  );
  source = patch(
    source,
    "if(view!==ticket||!dlg.open)throw Error()",
    "if(signal ? signal.aborted : view!==ticket||!dlg.open)throw Error()",
  );
  return patch(
    source,
    "withdrawn,isLive,checked}",
    `withdrawn,isLive,checked,
   sheetImage:(x,signal)=>bytes(x,null,{},signal),
   async confirmSheet(picks){
    if(!picks.length||picks.length>4)throw Error()
    const data=await request('library')
    if(!Array.isArray(data.items)||!Array.isArray(data.withdrawn))throw Error()
    for(const x of picks){
     const matches=data.items.filter(v=>v.id===x.assetId)
     if(matches.length!==1||data.withdrawn.includes(x.assetId)||!same(x,await item(matches[0])))throw Error()
    }
   }
  }`,
  );
}

function feedbackPanel(){
 const source=read('upstream/review.astro')
 const html=source.replace('data-asset-id={artwork.assetId} data-revision={revision}','')
 .replace(/ (for|id)=\{[^}]+\}\x60\}/g,' $1="note"')
 .replace(/\{\[1, 2, 3, 4, 5\].*\}/, [1,2,3,4,5].map(n=>'<label><input type="radio" name="quality" value="'+n+'" /> <span>'+n+'</span></label>').join(''))
 assert(!html.includes('{'))
 const original=read('upstream/review.ts')
 const start=original.indexOf('      const response = await fetch(')
 const end=original.indexOf('      loaded = true;')
 assert(start>0&&end>start)
 const controller=(original.slice(0,start)+'      const result = await feedback(action,input);\n'+original.slice(end)).replace(/      renderQuickLike\(.*\);/,'')
 const code=patch(patch(read('feedback.js'),"/*markup*/''",JSON.stringify(html)),'/*controller*/',controller)
 return buildSync({stdin:{contents:code,loader:'ts'},target:'es2022',write:false}).outputFiles[0].text
}
