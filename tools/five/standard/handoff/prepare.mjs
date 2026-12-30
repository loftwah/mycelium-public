import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, symlinkSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { buildSync } from "../node_modules/esbuild/lib/main.js";
const base = import.meta.dirname,
  modules = resolve(base, "../node_modules");
const oyster = join(modules, "@fungi.computer/oyster");
const { Share: share, Linkarooie: profile } = JSON.parse(
  readFileSync(join(base, "../recovery.json")),
);
assert.match(share.appId, /^app_[a-z0-9]+$/);
assert.match(profile.appId, /^app_[a-z0-9]+$/);
assert.notEqual(share.appId, profile.appId);
const id = JSON.stringify({ share: share.appId, profile: profile.appId });
function compiled(entry, name) {
  const js = buildSync({
    entryPoints: [join(base, entry + ".ts")],
    bundle: true,
    platform: "browser",
    target: "es2022",
    format: "iife",
    globalName: "adapter",
    write: false,
    minify: true,
  }).outputFiles[0].text;
  return "(()=>{" + js + ";return adapter." + name + "})()";
}
const original = readFileSync(
  join(oyster, "dist/standalone/prebuilt/worker.js"),
  "utf8",
);
assert.equal(
  createHash("sha256").update(original).digest("hex"),
  "12473a1538361cb92c35108b537863ed49e2a70b92d05165232fabc771f091c2",
);
const needle = "takeAppOpenRequest:()=>Promise.resolve(null)";
assert.equal(original.split(needle).length, 2);
const expression =
  "takeAppOpenRequest:" +
  compiled("share-launch", "shareLaunch") +
  "(" +
  id +
  ",window)";
const escaped = JSON.stringify(expression)
  .slice(1, -1)
  .replaceAll("'", "\\x27")
  .replaceAll("`", "\\x60");
const hook = ".onError(a4i)).fetch(e,t,n);if(t.OYSTER_TRIAL_LAUNCH_ID";
assert.equal(original.split(hook).length, 2);
const launch =
  "o=" +
  compiled("return-path", "afterResponse") +
  "(" +
  id +
  ",e.method,e.url,o);";
const js = original
  .replace(needle, () => escaped)
  .replace(hook, () => hook.replace(";if", ";" + launch + "if"));
const dir = resolve(process.argv[2]);
mkdirSync(dir, { mode: 0o700 });
const dist = join(dir, "dist/standalone");
mkdirSync(join(dist, "prebuilt"), { recursive: true });
symlinkSync(modules, join(dir, "node_modules"), "dir");
writeFileSync(
  join(dir, "package.json"),
  JSON.stringify({ type: "module", private: true }),
);
writeFileSync(
  join(dist, "try-worker.js"),
  readFileSync(join(oyster, "dist/standalone/try-worker.js")),
);
writeFileSync(join(dist, "prebuilt/worker.js"), js);
const patch = [
  "--- a/src/page/main.tsx",
  "+++ b/src/page/main.tsx",
  "@@ -1,3 +1,4 @@",
  '+import { shareLaunch } from "./share-launch.js";',
  ' import { readSessionWork } from "@fungi.computer/agar/inbox";',
  ' import { createDesktopSettingsGate } from "@fungi.computer/nacre";',
  ' import { WorkbenchHost } from "@fungi.computer/nacre/workbench-host";',
  "@@ -410,7 +411,7 @@",
  "       open: () => {",
  '         throw unavailable("that platform destination");',
  "       },",
  "-      takeAppOpenRequest: () => Promise.resolve(null),",
  "+      takeAppOpenRequest: shareLaunch(" + id + ", window),",
  "     },",
  "     prepareChild: async (launch) => {",
  "       const childConfig = await currentChild(launch);",
  "--- a/src/standalone/worker.ts",
  "+++ b/src/standalone/worker.ts",
  "@@ -3,6 +3,7 @@",
  "  * entry, plus agents on Workers AI. Bonsai is installed into it as an App",
  "  * Release (scripts/release.mjs); nothing here is specific to Bonsai.",
  "  */",
  '+import { afterResponse } from "./return-path.js";',
  " import {",
  "   createOysterGitWorker,",
  "   createOysterGitMcpOwner,",
  "@@ -440,15 +441,16 @@",
  "         tenant: async () => fetchOyster(request, env, context),",
  "       }).onError(standaloneWorkerErrorHandler),",
  "     ).fetch(request, env, context);",
  "+    const routed = afterResponse(" +
    id +
    ", request.method, request.url, response);",
  "     if (",
  "       env.OYSTER_TRIAL_LAUNCH_ID &&",
  '       request.method === "GET" &&',
  '       new URL(request.url).pathname === "/login"',
  "     ) {",
  "-      const out = new Response(response.body, response);",
  "+      const out = new Response(routed.body, routed);",
  '       out.headers.set("X-Oyster-Launch", env.OYSTER_TRIAL_LAUNCH_ID);',
  "       return out;",
  "     }",
  "-    return response;",
  "+    return routed;",
  "   },",
  " } satisfies ExportedHandler<StandaloneEnv>;",
];
for (const [file, folder] of [
  ["share-launch", "page/"],
  ["selection", ""],
  ["return-path", "standalone/"],
]) {
  const lines = readFileSync(join(base, file + ".ts"), "utf8")
    .replace("./selection.ts", "../selection.js")
    .trimEnd()
    .split("\n");
  patch.push(
    "--- /dev/null",
    "+++ b/src/" + folder + file + ".ts",
    "@@ -0,0 +1," + lines.length + " @@",
    ...lines.map((l) => "+" + l),
  );
}
writeFileSync(join(dir, "oyster.patch"), patch.join("\n") + "\n");
