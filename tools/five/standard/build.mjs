import { identities, linkPair, auditPair } from "./team-pair.mjs";
import { execFileSync } from "node:child_process";
import {
  readFileSync,
  writeFileSync,
  cpSync,
  mkdirSync,
  readdirSync,
} from "node:fs";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import {
  parseRelease,
  verifyRelease,
} from "./node_modules/@fungi.computer/oyster/dist/host.js";

process.umask(0o077);
const team = process.argv[3] === "--team-pair";
const paired = team || process.argv[3] === "--paired";
assert.equal(
  process.argv.length,
  team ? 5 : paired ? 4 : 3,
  "Pass the verified recovery directory",
);
const here = import.meta.dirname,
  input = resolve(process.argv[2]),
  out = join(
    input,
    team ? "team-paired" : paired ? "standard-paired" : "standard",
  );
const read = (p) => JSON.parse(readFileSync(p));
const ids = team ? identities(read(resolve(process.argv[4]))) : null;
const modules = join(here, "node_modules");
const env = {
  PATH: join(modules, ".bin") + ":" + process.env.PATH,
  HOME: out,
  WRANGLER_SEND_METRICS: "false",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_AUTHOR_DATE: "2026-12-30T00:00:00Z",
  GIT_COMMITTER_DATE: "2026-12-30T00:00:00Z",
};
mkdirSync(out);
const checks = {};
for (const [name, path, pin] of paired
  ? [
      ["Spin", "paired/spin", "boards/paired"],
      ["Share", "paired/share", "boards/paired"],
    ]
  : [
      ["Spin", "boards/spin", "boards"],
      ["Share", "sheets/share", "sheets"],
      ["Linkarooie", "collection", "profiles"],
      ["LDraw", "drawings", "drawings"],
      ["Paperwork", "paperwork-fonts", "forms"],
    ]) {
  const base = join(input, path, "modern"),
    paper = name === "Paperwork";
  const src = join(base, paper ? "src" : "source"),
    manifest = read(join(src, "package.json"));
  const pins = read(join(here, "..", pin, "pins.json"));
  const digest = (
    paired ? pins[name.toLowerCase()] : pins.spin ? pins.spin : pins
  ).modern;
  assert.equal(
    manifest.fungi.app.displayName,
    name === "Share" ? "Maestro Share" : name,
  );
  assert.equal(
    read(join(base, "dist/release.json")).artifact.artifactDigest,
    digest,
  );
  const cwd = join(out, name);
  mkdirSync(cwd);
  for (const part of paper ? ["bundle"] : ["bundle", "src"])
    cpSync(join(src, part), join(cwd, part), { recursive: true });
  if (!paper) {
    // Match the single Zod version resolved by the maintained backend snapshot.
    assert.equal(manifest.dependencies.zod, "4.6.7");
    manifest.packageManager = "pnpm@11.24.0";
    for (const file of ["pnpm-lock.yaml", "pnpm-workspace.yaml"])
      cpSync(join(here, file), join(cwd, file));
  }
  if (ids) linkPair(name, manifest, cwd, ids);
  writeFileSync(
    join(cwd, "package.json"),
    JSON.stringify(manifest, null, 2) + "\n",
  );
  writeFileSync(join(cwd, ".gitignore"), "dist/\nnode_modules/\n");
  const git = (...args) =>
    execFileSync("git", args, { cwd, env }).toString().trim();
  git("init", "-q", "-b", "main");
  git("add", "-f", ...readdirSync(cwd).filter((p) => p !== ".git"));
  git(
    "-c",
    "user.name=Private build",
    "-c",
    "user.email=build@example.invalid",
    "commit",
    "-qm",
    "Package " + name,
  );
  const commit = git("rev-parse", "HEAD");
  execFileSync(
    process.execPath,
    [join(modules, "create-fungi-app/dist/app-cli.js"), "build"],
    { cwd, env, stdio: "inherit" },
  );
  assert.equal(git("status", "--porcelain"), "");
  const dist = join(cwd, "dist"),
    release = parseRelease(read(join(dist, "release.json")));
  assert.equal(release.appId, manifest.fungi.appId);
  const builtDigest = ids
    ? await auditPair(
        name,
        join(input, "standard-paired", name, "dist"),
        dist,
        ids,
        digest,
      )
    : digest;
  assert.equal(release.artifact.artifactDigest, builtDigest);
  const pending = new Set(readdirSync(join(dist, "artifacts")));
  await verifyRelease(
    {
      get(ref) {
        const id = ref.split(":")[1];
        assert.match(id, /^[a-zA-Z0-9.-]+$/);
        pending.delete(id);
        return readFileSync(join(dist, "artifacts", id));
      },
    },
    release,
  );
  assert.equal(pending.size, 0);
  checks[name] = {
    projectCommit: commit,
    capturedRevision: release.artifact.provenance.sourceRevision,
    appId: release.appId,
    digest: builtDigest,
    artifacts: readdirSync(join(dist, "artifacts")).length,
  };
  console.log(name, builtDigest);
}
writeFileSync(
  join(out, "verified.json"),
  JSON.stringify(checks, null, 2) + "\n",
);
