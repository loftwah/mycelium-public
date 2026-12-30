// Package a prebuilt Maestro client and source-defined durable facet. No installs or uploads.
import {
  readFileSync,
  writeFileSync,
  readdirSync,
  mkdirSync,
  lstatSync,
  realpathSync,
  existsSync,
} from "node:fs";
import { resolve, join, sep, dirname, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

process.umask(0o077);
assert.equal(
  process.argv.length,
  process.argv[6]==="paired"?7:6,
  "node pack.mjs <project> <backend-sources> <new-output> <installed-sdk-project>",
);
const [app, backend, out, sdk] = process.argv.slice(2).map((v) => resolve(v));
const modules = realpathSync(join(sdk, "node_modules"));
const read = (p) => JSON.parse(readFileSync(p));
const sha = (b) => "sha256:" + createHash("sha256").update(b).digest("hex");
const version = (name) => read(join(modules, name, "package.json")).version;
const oyster = version("@fungi.computer/oyster");
const legacy = oyster === "0.25.0";
assert(legacy || oyster === "0.101.3", "Unsupported SDK");
const deps = Object.fromEntries(
  ["@fungi.computer/agar", "@fungi.computer/puffball", "zod"].map((id) => [
    id,
    version(id),
  ]),
);
assert.equal(deps["@fungi.computer/agar"], legacy ? "0.12.0" : "0.57.2");
assert.equal(deps["@fungi.computer/puffball"], legacy ? "0.6.0" : "0.30.2");
assert.equal(deps.zod, legacy ? "4.4.3" : "4.6.7");
assert.equal(version("esbuild"), "0.28.2");
const pkg = read(join(app, "package.json"));
assert.equal(pkg.private, true);
const share = pkg.name === "maestro-share";
const profile = pkg.name === "maestro-profile";
const drawing = pkg.name === "maestro-ldraw";
const nine = pkg.name === "top-nine";
if (!nine && !share && !profile && !drawing) assert.equal(pkg.name, "maestro-spin");
const meta = pkg.fungi;
assert.equal(meta.appId, nine ? "app_43c09adbd06a4f2a9f243" : drawing ? "app_3be37642b9c4a79a84f4a" : profile ? "app_a222ca8d8fccf4d95c847" : share ? "app_0a20b0e02de92b5c7f78b" : "app_a54ee76129f9484abe238");
const paired=process.argv[6]==="paired"
if(paired) assert(["maestro-share","maestro-spin"].includes(pkg.name))
const expectedRoute=paired?(share?{capabilities:["apps.open"]}:{capabilities:["apps.call","apps.open"],calls:[{appId:"app_0a20b0e02de92b5c7f78b",methods:["boardPreview"]}]}):{capabilities:[]}
assert.deepEqual(meta.app, {
  displayName: nine ? "Your Top Nine" : drawing ? "LDraw" : profile ? "Linkarooie" : share ? "Maestro Share" : "Spin",
  icon: nine ? "allApps" : "fungi",
  roles: [],
  handlers: [],
  ...expectedRoute,
  ...(profile && meta.app.storage ? {storage:[{key:"reader-theme", scopes:["member"], maxBytes:64}]} : {}),
  ...(share && meta.app.storage ? {storage:[{key:"archive-view", scopes:["member"], maxBytes:4096}]} : {}),
});
assert.equal(meta.build.kind, "bundled-html");
assert.equal(meta.build.entry, "bundle/index.html");
assert.equal(meta.build.backend, null);
meta.backendDefinition = "src/backend/methods.ts";
meta.build.backend = {
  entry: "src/backend/index.ts",
  exportName: "MyApp",
  compatibilityDate: "2026-09-04",
  runtime: { kind: "durable-facet", stateSchema: 1 },
};
pkg.type = "module";
pkg.dependencies = deps;
for (const from of [app, backend, sdk])
  assert(
    out !== from && !out.startsWith(from + sep),
    "Choose a separate output path",
  );
mkdirSync(out);
const cwd = join(out, "source"),
  dist = join(out, "dist"),
  work = join(out, "scratch");
mkdirSync(work);
mkdirSync(cwd);
const env = {
  PATH: process.env.PATH,
  HOME: work,
  TMPDIR: work,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_DATE: "2026-12-29T00:00:00Z",
  GIT_COMMITTER_DATE: "2026-12-29T00:00:00Z",
};
for (const k of Object.keys(process.env)) delete process.env[k];
Object.assign(process.env, env);
const manifest = {};
const write = (name, data) => {
  const target = join(cwd, name);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data, { flag: "wx" });
  manifest[name] = sha(data);
};
function copy(folder, to) {
  assert(lstatSync(folder).isDirectory());
  for (const item of readdirSync(folder, { withFileTypes: true })) {
    assert(
      !item.name.startsWith(".") && item.name !== "node_modules",
      "Unwanted project data in input directory",
    );
    const f = join(folder, item.name),
      dest = join(to, item.name);
    if (item.isDirectory()) copy(f, dest);
    else {
      assert(item.isFile(), "No symlinks in source");
      if (to.startsWith("src/backend"))
        assert(
          /\.(?:[cm]?[jt]s|json)$/.test(item.name),
          "Expected backend source files only",
        );
      write(dest, readFileSync(f));
    }
  }
}
copy(join(app, "bundle"), "bundle");
copy(backend, "src/backend");
for (const p of [
  meta.backendDefinition,
  meta.build.entry,
  meta.build.backend.entry,
  "bundle/bridge.js",
])
  assert(manifest[p], "Missing " + p);
write("package.json", JSON.stringify(pkg, null, 2) + "\n");
write(
  "toolchain.json",
  JSON.stringify({ oyster, esbuild: version("esbuild"), deps }, null, 2) + "\n",
);
// Trace the SDK modules for both the Worker and the build-only declaration.
// Snapshot the exact installed dependency inputs. No registry access or symlinks.
const { build } = await import(
  pathToFileURL(join(modules, "esbuild/lib/main.js")).href
);
const sdkInputs = await build({
  absWorkingDir: modules,
  stdin: {
    contents: `import "@fungi.computer/agar/backend-definition";
 import "@fungi.computer/agar/backend-declaration"; import "zod";`,
    resolveDir: dirname(modules),
  },
  bundle: true,
  treeShaking: false,
  format: "esm",
  platform: "neutral",
  conditions: ["workerd", "worker", "browser"],
  target: "es2022",
  metafile: true,
  write: false,
  logLevel: "silent",
});
const included = new Set();
function include(f) {
  if (included.has(f)) return;
  const key = relative(modules, f);
  assert(
    !key.startsWith("..") && !key.startsWith("/"),
    "Dependency outside the selected SDK",
  );
  assert(lstatSync(f).isFile(), "Expected regular dependency file");
  included.add(f);
  write(join("node_modules", key), readFileSync(f));
}
for (const name of Object.keys(sdkInputs.metafile.inputs)) {
  if (name === "<stdin>") continue;
  const f = resolve(modules, name);
  include(f);
  for (let d = dirname(f); d !== modules; d = dirname(d)) {
    assert(d.startsWith(modules + sep));
    for (const item of [
      "package.json",
      "LICENSE",
      "LICENSE.md",
      "LICENSE.txt",
      "NOTICE",
    ]) {
      if (existsSync(join(d, item))) include(join(d, item));
    }
  }
}
const git = (...args) =>
  execFileSync("git", args, { cwd, env }).toString().trim();
git("init", "-q", "-b", "main");
git("add", "-f", ".");
git(
  "-c",
  nine ? "user.name=Top Nine private build" : drawing ? "user.name=LDraw private build" : profile ? "user.name=Linkarooie private build" : share ? "user.name=Share private build" : "user.name=Spin private build",
  "-c",
  "user.email=build@example.invalid",
  "commit",
  "-qm",
  nine ? "Package Maestro Top Nine" : drawing ? "Package LDraw and private drafts" : profile ? "Package Linkarooie client and durable facet" : share ? "Package Share client and durable facet" : "Package Spin client and durable facet",
);
const revision = git("rev-parse", "HEAD");
const entry = (f) =>
  pathToFileURL(join(modules, "@fungi.computer/oyster/dist", f)).href;
const { packRelease } = await import(entry("pack.js"));
await packRelease({
  appId: meta.appId,
  sourceDirectory: cwd,
  sourceRevision: "git:" + revision,
  recipe: meta.build,
  outDirectory: dist,
});
const { parseRelease, verifyRelease } = await import(
  entry(legacy ? "release.js" : "host.js")
);
const release = parseRelease(read(join(dist, "release.json")));
assert.equal(release.appId, meta.appId);
const remaining = new Set(readdirSync(join(dist, "artifacts")));
const get = (ref) => {
  const id = ref.slice("artifact:".length);
  assert(/^[a-z0-9.-]+$/i.test(id) && id !== "." && id !== "..");
  remaining.delete(id);
  return readFileSync(join(dist, "artifacts", id));
};
const verified = await verifyRelease({ get }, release);
assert.equal(remaining.size, 0);
const descriptor = JSON.parse(get(verified.backend.artifactRef));
assert.equal(descriptor.exportName, "MyApp");
const root = JSON.parse(get(release.artifact.artifactRef));
const assets = JSON.parse(get(root.ui.artifactRef)).assets;
for (const asset of assets)
  assert.equal(
    sha(get(asset.artifactRef)),
    manifest["bundle" + asset.path],
    asset.path,
  );
assert.equal(
  assets.length,
  Object.keys(manifest).filter((k) => k.startsWith("bundle/")).length,
);
const api = Object.fromEntries(
  Object.entries(verified.api.methods).map(([key, m]) => {
    assert.deepEqual(m.requires, []);
    assert(["read", "write"].includes(m.effect));
    return [key, m.effect];
  }),
);
assert(Object.keys(api).length > 0);
assert.deepEqual(root.declaration.capabilities, expectedRoute.capabilities);
if(paired)assert.deepEqual(root.declaration.calls,expectedRoute.calls);
assert.deepEqual(root.declaration.storage,meta.app.storage);
assert.equal(git("status", "--porcelain"), "");
const receipt = {
  oyster,
  deps,
  appId: release.appId,
  releaseId: release.releaseId,
  releaseDigest: release.artifact.artifactDigest,
  sourceRevision: revision,
  assets: assets.length,
  bridge: manifest["bundle/bridge.js"],
  backend: verified.backend,
  api,
  capabilities: root.declaration.capabilities,
};
writeFileSync(
  join(out, "receipt.json"),
  JSON.stringify(receipt, null, 2) + "\n",
);
writeFileSync(
  join(out, "sources.json"),
  JSON.stringify(manifest, null, 2) + "\n",
);
console.log(JSON.stringify(receipt));
