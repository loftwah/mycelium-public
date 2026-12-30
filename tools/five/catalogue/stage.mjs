import { previews, addPreviews } from "./preview-stage.mjs";
import { join } from "node:path";
import { readFileSync, writeFileSync, copyFileSync } from "node:fs";
import assert from "node:assert/strict";
const root = import.meta.dirname;
const read = (p) => readFileSync(p, "utf8");
const manifest = JSON.parse(read(join(root, "manifest.json")));
const variants = JSON.parse(read(join(root, "formats.json")));
function patch(src, match, replacement) {
  assert.equal(src.split(match).length, 2, match);
  return src.replace(match, () => replacement);
}
export function installArchive(path, data) {
  const allowed = [];
  assert.equal(variants.length, 113);
  const slots = new Set();
  for (const file of [...manifest, ...variants]) {
    const x = data.find((v) => v.assetId === file.id);
    assert(x && x.thumb && !x.hiddenFromGallery);
    if (file.slot) {
      const format = x.formats[file.slot - 1];
      assert(
        Number.isInteger(file.slot) &&
          format &&
          format.url.endsWith("." + file.ext),
      );
      if (format.sha256) assert.equal(format.sha256, file.sha);
      slots.add(file.id + "/" + file.slot);
    } else {
      assert(!x.full && x.original.url === x.previewUrl);
      assert.equal(x.original.sha256, file.sha);
    }
    assert.match(file.sha, /^[a-f0-9]{64}$/);
    assert(file.hashes.length <= 140);
    assert.equal(x.revision, file.revision);
    assert.match(file.ext, /^(jpg|png|webp)$/);
    assert.equal(file.hashes.length, Math.ceil(file.size / 45000));
    assert(file.hashes.every((h) => /^[a-f0-9]{64}$/.test(h)));
    allowed.push([
      file.sha,
      {
        length: file.hashes.length,
        last: file.size - (file.hashes.length - 1) * 45000,
        hashes: file.hashes,
      },
    ]);
  }
  assert.equal(slots.size, 113);
  assert.equal(allowed.length, 279);
  assert.equal(new Map(allowed).size, 279);
  addPreviews(allowed, data);
  writeFileSync(
    join(path, "allowed.mjs"),
    "export const previewCount=" +
      previews.length +
      ";export const sources=new Map(" +
      JSON.stringify(allowed) +
      ")",
  );
  copyFileSync(join(root, "archive.mjs"), join(path, "catalogue.mjs"));
  const refs = JSON.parse(read(join(root, "detail/images/refs.json")));
  const detailKeys = previews.map(({ id }) => {
    const x = data.find((item) => item.assetId === id);
    const url = new URL(x.previewUrl);
    assert.equal(url.origin, "https://woodhouse.loftwah.com");
    const ref = refs[id] ?? url.pathname.match(/-([a-f0-9]{16})\.\w+$/)?.[1];
    if (Array.isArray(ref)) {
      assert.match(ref[1], /^[a-f0-9]{40}$/);
      assert(ref[0] > 0 && ref[0] <= 33554432);
    } else assert.match(ref, /^[a-f0-9]{16}$/);
    return [id, ref];
  });
  assert.equal(new Map(detailKeys).size, 3666);
  const originals = JSON.parse(read(join(root, "detail/originals.json")));
  const objects = JSON.parse(read(join(root, "detail/objects.json")));
  for (const { id } of previews) {
    const x = data.find((item) => item.assetId === id);
    const url = new URL(x.original.url);
    assert.equal(url.origin, "https://woodhouse.loftwah.com");
    assert(!x.hiddenFromGallery && !x.live);
    assert.notEqual(Object.hasOwn(originals, id), Object.hasOwn(objects, id));
    const ref = originals[id] ?? objects[id];
    if (Array.isArray(ref)) {
      assert(Number.isSafeInteger(ref[0]) && ref[0] > 0 && ref[0] <= 33554432);
      assert.match(ref[1], /^[a-f0-9]{40}$/);
    } else {
      assert.match(ref, /^[a-f0-9]{64}$/);
      assert(url.pathname.includes("-" + ref.slice(0, 16) + "."));
    }
    detailKeys.push(["original/" + id, ref]);
  }
  assert.equal(new Map(detailKeys).size, 7332);
  writeFileSync(
    join(path, "detail-keys.mjs"),
    "export const detailKeys=new Map(" + JSON.stringify(detailKeys) + ")",
  );
  copyFileSync(
    join(root, "detail/images/store.mjs"),
    join(path, "detail-store.mjs"),
  );
  const file = join(path, "methods.ts");
  writeFileSync(
    file,
    patch(
      patch(
        read(file),
        "export const appBackend =",
        `
 import {archive} from './catalogue.mjs'
 import {detailPart} from './detail-store.mjs'
 const detailAddress={id,index:z.number().int().min(0).max(745)}
 const detailSize=z.number().int().min(1).max(33554432)
 const sourcePart={digest,index}
 const archiveBytes=z.string().min(4).max(60000)
 const archiveMethod=(name:string,description:string,effect:"read"|"write",input:z.ZodType,output:z.ZodType)=>defineAppMethod({
 description,effect,input,output,hidden:true,requires:[],
 handler:(data,context:any,caller)=>archive(context.ctx.storage.sql,caller,name,data)
 })
 export const appBackend =`,
      ),
      "    loadShelf: method(",
      `
    readDetailPart:defineAppMethod({description:"Read an installed public artwork preview or original.",effect:"read",hidden:true,requires:[],input:z.strictObject(detailAddress),output:z.strictObject({...reply,bytes:archiveBytes.optional(),digest:digest.optional(),size:detailSize.optional()}),handler:(data,context:any,caller)=>detailPart(context.ctx.storage.sql,caller,false,data)}),
    installDetailPart:defineAppMethod({description:"Restore a verified public artwork preview or original as owner.",effect:"write",hidden:true,requires:[],input:z.strictObject({...detailAddress,bytes:archiveBytes,digest,size:detailSize}),output:status,handler:(data,context:any,caller)=>detailPart(context.ctx.storage.sql,caller,true,data)}),
    archiveImages:archiveMethod("archiveImages","List installed public archive image checksums.","read",empty,z.strictObject({...reply,ready:z.array(digest).max(279).optional(),previews:z.string().max(3666).optional()})),
    archivePart:archiveMethod("archivePart","Read a checked part of a complete public archive image.","read",z.strictObject(sourcePart),z.strictObject({...reply,bytes:archiveBytes.optional()})),
    installArchivePart:archiveMethod("installArchivePart","Restore an exact version of a published archive image as owner.","write",z.strictObject({...sourcePart,bytes:archiveBytes}),status),
    loadShelf: method(`,
    ),
  );
}
export function galleryFiles(source) {
  source = patch(
    source,
    "JSON.stringify(result.file)",
    "JSON.stringify(await portableBoard(result))",
  );
  const wall = patch(
    read(join(root, "preview-wall.js")),
    "/*archivePreviews*/ []",
    JSON.stringify(
      previews.map(({ id, sha, ext, size }) => ({ id, sha, ext, size })),
    ),
  );
  source = patch(
    source,
    "function render(){",
    wall +
      "\n" +
      read(join(root, "preview-import.js")) +
      "\nconst detailRestore=window.mountDetailRestore(nav,data),originalRestore=window.mountDetailRestore(nav,data,true);" +
      "\nfunction render(){\n clearPreviews()",
  );
  source = patch(
    source,
    "img.src=x.thumb;img.alt=x.alt;",
    "showTile(img,x);img.alt=x.alt;",
  );
  source = patch(
    source,
    "const src = x.thumb || x.full;",
    "if(x.previewFile)return readArchiveFile(x.previewFile);const src = x.thumb || x.full;",
  );
  source = patch(
    source,
    "   upload.hidden=!owner",
    "   upload.hidden=!owner\n   previewPanel.hidden=!owner\n   detailRestore.hidden=!owner\n   originalRestore.hidden=!owner",
  );
  const files = manifest.map(({ id, sha, size, ext }) => [
    id,
    { sha, size, ext },
  ]);
  source = patch(
    source,
    "function show(parent,x,multiple=false){",
    read(join(root, "browser.js")).replace("/*files*/", () =>
      JSON.stringify(files),
    ) + "\n function show(parent,x,multiple=false){",
  );
  source = patch(
    source,
    "const response=await fetch(source,{cache:'no-store',redirect:'error'})",
    "if(x.previewFile)return readArchiveFile(x.previewFile);if(x.archiveFile)return archiveBlob(x);const response=await fetch(source,{cache:'no-store',redirect:'error'})",
  );
  source = patch(
    source,
    "live.ready().then(readView)",
    "Promise.all([live.ready(),refreshArchive(),readTeam()]).then(readView)",
  );
  const picker = read(join(root, "picker.js")).replace("/*variants*/", () =>
    JSON.stringify(
      variants.map(({ id, slot, sha, size, ext }) => ({
        id,
        slot,
        sha,
        size,
        ext,
      })),
    ),
  );
  source = patch(
    source,
    "const availableFiles=new Map(",
    picker + "\nconst availableFiles=new Map(",
  );
  source = patch(
    source,
    "  verified().then(blob=>{",
    "  if(!multiple&&(x.formats?.length||x.archiveFile||x.previewFile))return formatPicker(parent,x,img,status,verified,source,ticket)\n  verified().then(blob=>{",
  );
  source = patch(
    source,
    "function cleanup(){live?.closeReview();",
    "function cleanup(){activeImageRead?.abort();activeImageRead=undefined;live?.closeReview();",
  );
  return source;
}
