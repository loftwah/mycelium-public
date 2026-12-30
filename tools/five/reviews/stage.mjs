import { buildSync } from "../legacy/node_modules/esbuild/lib/main.js";
import { cpSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
const here = import.meta.dirname;
const read = (p) => readFileSync(join(here, p), "utf8");
const bundle = (source, format) =>
  buildSync({
    stdin: { contents: source, resolveDir: here },
    write: false,
    format,
    platform: "browser",
    bundle: true,
    minify: true,
    target: "es2022",
    legalComments: "none",
  }).outputFiles[0].text;
function replace(s, a, b) {
  assert.equal(s.split(a).length, 2, a);
  return s.replace(a, () => b);
}
export function prepare(path, data) {
  cpSync(join(here, "../live/backend"), path, { recursive: true });
  const ids = data
    .filter(
      (x) => !x.live && !x.hiddenFromGallery && !x.assetId.startsWith("live-"),
    )
    .map((x) => x.assetId)
    .sort();
  assert(ids.length > 1000);
  writeFileSync(
    join(path, "archive.mjs"),
    "export const visible=new Set(" + JSON.stringify(ids) + ")",
  );
  writeFileSync(
    join(path, "rules.mjs"),
    bundle("export * from '../boards/upstream/shortlist-library.ts'", "esm"),
  );
  writeFileSync(join(path, "reviews.mjs"), read("database.mjs"));
  let db = replace(
    read("../live/backend/database.mjs"),
    "const methods = new Set([",
    'import {reviews} from "./reviews.mjs";\nconst methods = new Set(["loadReviews","addReviews","removeReview",',
  );
  db = replace(
    db,
    'if (method === "loadShelf")',
    'if (["loadReviews","addReviews","removeReview"].includes(method))return reviews(sql,actor.memberId,method,input);\n  if (method === "loadShelf")',
  );
  writeFileSync(join(path, "database.mjs"), db);
  const methods = replace(
    read("../live/backend/methods.ts"),
    "export const appBackend =",
    `
 const review=z.strictObject({name:z.string().max(60),note:z.string().max(500),ids:z.array(z.string().max(128)).min(1).max(4),choice:z.string().max(128)})
 const boards=z.array(review).max(24)
 const reviewed=z.strictObject({...reply,version:version.optional(),boards:boards.optional()})
 export const appBackend =`,
  );
  writeFileSync(
    join(path, "methods.ts"),
    replace(
      methods,
      "    loadShelf: method(",
      `
 loadReviews:method("loadReviews","Read your private named boards and decisions.","read",empty,reviewed),
 addReviews:method("addReviews","Add private named artwork boards at the expected version.","write",z.strictObject({version,boards}),reviewed),
 removeReview:method("removeReview","Remove your exact saved board at the expected version.","write",z.strictObject({version,board:review}),reviewed),
    loadShelf: method(`,
    ),
  );
}
export function board(source) {
  const code = bundle(read("panel.js"), "iife");
  source = replace(
    source,
    "  function draw() {",
    code +
      "\nconst reviewPanel=window.mountBoardReviews({panel,check,change,inspect:id=>open(items.get(id)),ids:()=>ids.slice()});\n  function draw() {\n    reviewPanel.update([]);",
  );
  source = replace(
    source,
    "    info.pieces.forEach((piece, i) => {",
    "    reviewPanel.update(info.pieces);\n    info.pieces.forEach((piece, i) => {",
  );
  source = replace(
    source,
    "    panel.showModal();",
    "    panel.showModal();\n    reviewPanel.refresh();",
  );
  return source;
}
