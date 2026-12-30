import { mergeLibrary } from "./library-merge.mjs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { resolve, join } from "node:path";
import {
  mkdirSync,
  readdirSync,
  copyFileSync,
  cpSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import assert from "node:assert/strict";
const here = import.meta.dirname;
const [assets, root] = process.argv.slice(2).map((x) => resolve(x));
const source = join(assets, "projects/ldraw");
const run = (script, ...args) =>
  execFileSync(
    process.execPath,
    [join(here, "../authority", script), ...args],
    { stdio: "inherit" },
  );
// Only the reviewed archive removes the upstream collaboration defaults.
const main = "assets/index-B3cfwwum.js";
assert.equal(
  createHash("sha256")
    .update(readFileSync(join(source, "bundle", main)))
    .digest("hex"),
  "7acc2ac48d1f916d1d9725f03b368a0aec15a4536931f23b78a36ff9f5cf0dae",
  "Use the reviewed private LDraw archive before packaging",
);
mkdirSync(root);
for (const [mode, sdk] of [
  ["legacy", resolve(here, "../legacy")],
  ["modern", resolve(here, "../../../spin-draw")],
]) {
  const client = join(root, mode + "-client");
  mkdirSync(client);
  copyFileSync(join(source, "package.json"), join(client, "package.json"));
  const bundle = join(client, "bundle");
  cpSync(join(source, "bundle"), bundle, { recursive: true });
  function patch(path, from, to) {
    const file = join(bundle, path),
      s = readFileSync(file, "utf8");
    assert.equal(
      s.split(from).length,
      from.startsWith("Drawings stay in IndexedDB") ? 3 : 2,
      from,
    );
    writeFileSync(
      file,
      s.replaceAll(from, () => to),
    );
  }
  patch(
    "index.html",
    '<script src="./bridge.js"></script>',
    '<script src="./bridge.js"></script><script src="./drafts.js"></script>',
  );
  patch(
    main,
    "let r=await YY();",
    "let r=await window.drawingDraft.start(UY);",
  );
  patch(
    main,
    "je.current=!0}catch(e){if(t)return;s(e instanceof Error?e.message:`Local draft",
    "je.current=!1}catch(e){if(t)return;s(e instanceof Error?e.message:`Local draft",
  );
  patch(
    main,
    "Recovered previous local save",
    "Recovered previous Oyster draft",
  );
  patch(
    main,
    "Restored from this browser",
    "Opened Oyster draft · save changes manually",
  );
  patch(
    main,
    "The latest local save was damaged. The previous save was recovered; download a copy.",
    "Latest draft damaged. Recovered the previous save. Download an editable copy.",
  );
  patch(
    main,
    "Local browser storage · keep an editable download",
    "In memory · Save editable or choose Draft",
  );
  const html = join(bundle, "index.html");
  const markup = readFileSync(html, "utf8")
    .replaceAll(
      "Your drawings stay in this browser — no account or uploads.",
      "Choose Draft to save a private copy in Oyster. Otherwise your drawing stays in the tab.",
    )
    .replace(
      "Drafts stay in this browser.",
      "Use Draft to keep an Oyster copy.",
    );
  assert(!markup.includes("stay in this browser"));
  writeFileSync(html, markup);
  patch(
    main,
    "Images are embedded locally. Nothing is uploaded or fetched from a remote service.",
    "Images stay in the drawing. Saving a draft to Oyster includes them.",
  );
  patch(
    main,
    "Drawings stay in IndexedDB; presentation and exports stay in the browser.",
    "Oyster drafts are optional. Presentation and exports run in the browser.",
  );
  patch(
    main,
    "JB=(e,t)=>{let n=[];for(let r of t)qB(e,r)&&n.push(r);return[...n,...e]}",
    "JB=(e,t)=>(" + mergeLibrary.toString() + ")(e,t,qB)",
  );
  patch(
    main,
    "children:Q(`labels.personalLib`)}),e&&",
    "children:Q(`labels.personalLib`)}),(0,M.jsx)(`p`,{id:`library-storage-note`,style:{whiteSpace:`normal`,fontSize:`13px`,lineHeight:1.45,margin:`4px 0 10px`},children:`Personal items last until you reload. Choose Save to... in the library menu, then Open to restore them. A drawing draft does not include your library.`}),e&&",
  );
  // Excalidraw resolves relative font paths at the origin root. Resolve
  // against the installed release first so exported SVGs can embed fonts.
  patch(
    "asset-path.js",
    "'./excalidraw-assets/'",
    "new URL('./excalidraw-assets/', document.currentScript.src).href",
  );
  // Keep all seven Excalifont subsets available when the connection drops.
  const fonts = join(bundle, "excalidraw-assets/fonts/Excalifont");
  const subsets = readdirSync(fonts)
    .filter((name) => name.endsWith(".woff2"))
    .sort();
  assert.equal(subsets.length, 7);
  for (const name of subsets) {
    const bytes = readFileSync(join(fonts, name));
    assert.equal(bytes.toString("ascii", 0, 4), "wOF2");
    patch(
      main,
      "./fonts/Excalifont/" + name,
      "data:font/woff2;base64," + bytes.toString("base64"),
    );
  }
  patch(
    main,
    "async getContent(e){let t=0,n=[];for(;t<this.urls.length;)",
    'async getContent(e){if(String(this.urls[0]).startsWith("data:font/woff2;base64,"))return String(this.urls[0]);let t=0,n=[];for(;t<this.urls.length;)',
  );
  // Never silently put a host URL into an exported font declaration.
  patch(
    main,
    "this.urls.length?this.urls[this.urls.length-1].toString():``",
    "(()=>{throw Error(`Could not embed a font. Reconnect and try again, or save an editable copy.`)})()",
  );
  // Use Oyster's asynchronous receipt for the editor and preview downloads.
  // Keep the pending state scoped to a single tab, even for repeated Cmd+S.
  patch(
    main,
    "function eZ(e,t){let n=URL.createObjectURL(e);Object.assign(document.createElement(`a`),{href:n,download:t}).click(),setTimeout(()=>URL.revokeObjectURL(n),1e3)}",
    [
      "let drawingSaving=false;",
      "async function eZ(blob,name,notice){",
      "if(drawingSaving)return;",
      "drawingSaving=true;",
      'try{notice("Preparing "+name+"…");',
      "await window.saveToHost(name,blob);",
      'notice("Check Downloads for "+name+".")}',
      'catch{notice("Download not confirmed. Keep the drawing open and try again.")}',
      "finally{drawingSaving=false}}",
    ].join(""),
  );
  patch(
    main,
    "),`drawing.excalidraw`),ge(`Saved an editable .excalidraw download`)",
    "),`drawing.excalidraw`,ge)",
  );
  patch(
    main,
    "[he,ge]=(0,m.useState)(``)",
    "[he,ge]=(0,m.useState)(``),[exportNotice,setExportNotice]=(0,m.useState)(``)",
  );
  patch(
    main,
    "function nt(){w(void 0),De.current",
    "function nt(){setExportNotice(``),w(void 0),De.current",
  );
  patch(
    main,
    "children:C.selection?`Save editable selection`:`Save editable drawing`})]}),",
    "children:C.selection?`Save editable selection`:`Save editable drawing`})]}),(0,M.jsx)(`div`,{role:`status`,children:exportNotice}),",
  );
  patch(
    main,
    "function tt(){C&&eZ(C.editable,C.selection?`selection.excalidraw`:`drawing.excalidraw`)}",
    "function tt(){C&&eZ(C.editable,C.selection?`selection.excalidraw`:`drawing.excalidraw`,setExportNotice)}",
  );
  patch(
    main,
    "eZ(C.blob,`${C.selection?`selection`:`drawing`}.${C.kind}`)",
    "eZ(C.blob,`${C.selection?`selection`:`drawing`}.${C.kind}`,setExportNotice)",
  );
  const anchor = "children:y?`Save whole drawing`:`Save editable`})";
  patch(
    main,
    anchor,
    anchor +
      ",(0,M.jsx)(`button`,{id:`open-draft`,disabled:!n,onClick:()=>window.drawingDraft.open(()=>NS(e.getSceneElementsIncludingDeleted(),e.getAppState(),e.getFiles(),`local`),UY),children:`Draft`})",
  );
  patch(
    main,
    "n=UY(await e.text());if(!await window.confirmDrawing",
    "n=await window.drawingDraft.inspect(UY(await e.text()));if(!await window.confirmDrawing",
  );
  copyFileSync(join(here, "drafts.js"), join(bundle, "drafts.js"));
  run("make-bridge.mjs", sdk, join(bundle, "bridge.js"), "ldraw");
  run("pack.mjs", client, join(here, "backend"), join(root, mode), sdk);
}
