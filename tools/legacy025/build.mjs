// Build from a committed tree. Keep these separate from the current SDK releases.
import { execFileSync as run } from "node:child_process";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  realpathSync,
  renameSync,
} from "node:fs";
import { resolve, join, sep } from "node:path";
import assert from "node:assert/strict";

process.umask(0o077);
const read = (p) => JSON.parse(readFileSync(p));
const dir = import.meta.dirname;
const repo = resolve(dir, "../..");
const catalog =
  "spin-draw launch-kit migration-map link-check top-nine this-or-that pass-the-phone dock-drop usage-explainer cut sleeve".split(
    " ",
  );
const [cli, output, revision, ...requested] = process.argv.slice(2);
assert.ok(
  cli && output && revision,
  "Usage: node build.mjs <Oyster 0.101.3 build project> <external output directory> <commit> [app ...]",
);
assert.equal(process.version, "v24.21.0");
assert.equal(run("npm", ["--version"]).toString().trim(), "11.19.0");
const oyster = resolve(cli, "node_modules/@fungi.computer/oyster");
assert.equal(read(join(oyster, "package.json")).version, "0.101.3");
const scaffold = resolve(cli, "node_modules/create-fungi-app");
assert.equal(read(join(scaffold, "package.json")).version, "0.0.437");
const builder = join(scaffold, "dist/app-cli.js");
const sourceGit = (...args) =>
  run("git", ["-C", repo, ...args], { maxBuffer: 32 * 1024 * 1024 });
const rev = sourceGit(
  "rev-parse",
  "--verify",
  "--end-of-options",
  revision + "^{commit}",
)
  .toString()
  .trim();
const date = sourceGit("show", "-s", "--format=%cI", rev).toString().trim();
const base = realpathSync(output);
assert.ok(
  !base.startsWith(repo + sep) && base !== repo,
  "Choose a separate output directory",
);
for (const app of requested.length ? requested : catalog) {
  assert.ok(catalog.includes(app), "Unknown app");
  const root = join(base, rev, app);
  mkdirSync(join(base, rev), { recursive: true });
  // Refuse to overwrite old sources or mix previously built artifacts.
  mkdirSync(root);
  const cwd = join(root, "src");
  mkdirSync(cwd);
  run("tar", ["-xf", "-"], {
    cwd,
    input: sourceGit("archive", rev + ":" + app),
  });
  const pkg = read(join(cwd, "package.json"));
  const lock = read(
    join(dir, app === "link-check" ? "link-check.lock.json" : "apps.lock.json"),
  );
  pkg.version += "-oyster025.1";
  const pinned = lock.packages[""].dependencies;
  pkg.dependencies = {};
  for (const key of [
    "@fungi.computer/agar",
    "@fungi.computer/puffball",
    "@fungi.computer/caps",
    "@fungi.computer/cairn",
    "@fungi.computer/capnweb",
    "effect",
    "zod",
    "@tanstack/react-query",
    "react",
    "react-dom",
    "htmlparser2",
  ]) {
    if (pinned[key]) pkg.dependencies[key] = pinned[key];
  }
  assert.deepEqual(pkg.dependencies, pinned);
  // Keep the older host protocol while updating its shared build dependencies.
  pkg.overrides = {
    zod: "$zod",
    "postcss-selector-parser": "6.1.6",
    semver: "7.8.6",
    "smol-toml": "1.9.1",
  };
  pkg.devDependencies = {
    vite: "8.2.6",
    "@vitejs/plugin-react": "6.1.1",
    esbuild: "0.28.2",
  };
  assert.deepEqual(pkg.devDependencies, lock.packages[""].devDependencies);
  delete pkg.scripts;
  for (const target of [lock, lock.packages[""]]) {
    target.name = pkg.name;
    target.version = pkg.version;
  }
  for (const [file, value] of [
    ["package.json", pkg],
    ["package-lock.json", lock],
  ]) {
    writeFileSync(join(cwd, file), JSON.stringify(value, null, 2) + "\n");
  }
  for (const file of readdirSync(cwd, { recursive: true }).filter((f) =>
    /\.[cm]?[tj]sx?$/.test(f),
  )) {
    const p = join(cwd, file);
    writeFileSync(
      p,
      readFileSync(p, "utf8").replaceAll(
        "@fungi.computer/agar-browser",
        "@fungi.computer/agar",
      ),
    );
  }
  const git = (...args) =>
    run("git", args, {
      cwd,
      env: {
        PATH: process.env.PATH,
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_AUTHOR_DATE: date,
        GIT_COMMITTER_DATE: date,
      },
    })
      .toString()
      .trim();
  git("init", "-b", "main");
  git("add", "-A");
  git(
    "-c",
    "user.name=Compatibility test",
    "-c",
    "user.email=test@example.invalid",
    "commit",
    "-m",
    "Oyster 0.25 compatibility from " + rev,
  );
  // The app CLI selects the updated HTML recipe. A raw packRelease call
  // uses the older default Vite recipe even with the newer packer installed.
  run(process.execPath, [builder, "build"], { cwd, stdio: ["ignore", 2, 2] });
  const dist = join(root, "dist");
  const release = read(join(cwd, "dist/release.json"));
  assert.equal(release.appId, pkg.fungi.appId);
  renameSync(join(cwd, "dist"), dist);
  console.log(
    JSON.stringify({
      rev,
      app,
      version: pkg.version,
      releaseId: release.releaseId,
    }),
  );
}
