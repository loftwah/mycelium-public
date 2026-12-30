import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import {
  parseRelease,
  verifyRelease,
} from "./node_modules/@fungi.computer/oyster/dist/host.js";

const here = import.meta.dirname;
const json = (path) => JSON.parse(readFileSync(path));
const expected = json(join(here, "recovery.json"));
const pins = {
  Spin: "boards/paired",
  Share: "boards/paired",
  Linkarooie: "profiles",
  LDraw: "drawings",
  Paperwork: "forms",
};
assert.equal(
  process.argv.length,
  3,
  "Supply the directory of five trusted Git bundles",
);
const input = resolve(process.argv[2]);
assert.deepEqual(
  json(join(input, "verified.json")),
  expected,
  "Choose the matching recovery revision",
);
const modules = join(here, "node_modules");
const env = {
  PATH: join(modules, ".bin") + ":" + process.env.PATH,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  WRANGLER_SEND_METRICS: "false",
  CI: "true",
  HOME: process.env.HOME,
};
for (const [name, folder] of Object.entries(pins)) {
  const record = expected[name];
  const pin = json(join(here, "..", folder, "pins.json"));
  assert.equal(
    record.digest,
    (pin[name.toLowerCase()] ?? pin).modern,
    name + " recovery is stale",
  );
  const file = join(input, name + ".bundle");
  const data = readFileSync(file);
  assert.equal(
    createHash("sha256").update(data).digest("hex"),
    record.sha256,
    name + " bundle checksum",
  );
  assert.equal(data.length, record.bytes);
}
for (const name of Object.keys(pins)) {
  const record = expected[name];
  const dir = mkdtempSync(join(tmpdir(), "mycelium-"));
  try {
    const cwd = join(dir, "app");
    const git = (...args) =>
      execFileSync("git", args, { cwd: dir, env, encoding: "utf8" }).trim();
    git(
      "clone",
      "--quiet",
      "--branch",
      "main",
      join(input, name + ".bundle"),
      "app",
    );
    git("-C", cwd, "fsck", "--strict");
    assert.equal(git("-C", cwd, "rev-parse", "HEAD"), record.projectCommit);
    assert.equal(
      git("-C", cwd, "ls-files", "-z").split("\0").length - 1,
      record.files,
    );
    const fungi = json(join(cwd, "package.json")).fungi;
    assert.equal(fungi.appId, record.appId);
    execFileSync(
      process.execPath,
      [join(modules, "create-fungi-app/dist/app-cli.js"), "build"],
      { cwd, env, stdio: "inherit" },
    );
    assert.equal(git("-C", cwd, "status", "--porcelain"), "");
    const dist = join(cwd, "dist");
    const release = parseRelease(json(join(dist, "release.json")));
    assert.equal(release.appId, record.appId);
    assert.equal(release.artifact.artifactDigest, record.digest);
    assert.equal(
      release.artifact.provenance.sourceRevision,
      record.capturedRevision,
    );
    const artifacts = join(dist, "artifacts");
    const pending = new Set(readdirSync(artifacts));
    assert.equal(pending.size, record.artifacts);
    function get(ref) {
      assert.match(ref, /^artifact:[a-zA-Z0-9.-]+$/);
      const key = ref.slice(9);
      pending.delete(key);
      return readFileSync(join(artifacts, key));
    }
    await verifyRelease({ get }, release);
    assert.equal(pending.size, 0);
    const app = JSON.parse(get(release.artifact.artifactRef)).declaration;
    console.log(
      JSON.stringify({
        name,
        files: record.files,
        artifacts: record.artifacts,
        digest: record.digest,
        capabilities: app.capabilities,
        calls: app.calls,
        storage: app.storage,
      }),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
