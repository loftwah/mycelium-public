import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  parseRelease,
  verifyRelease,
} from "./node_modules/@fungi.computer/oyster/dist/host.js";

const original = {
  Spin: "app_a54ee76129f9484abe238",
  Share: "app_0a20b0e02de92b5c7f78b",
};
const peer = (name) => (name === "Spin" ? "Share" : "Spin");
const calls = (id) => [{ appId: id, methods: ["boardPreview"] }];
export function identities(raw) {
  assert.deepEqual(
    Object.keys(raw).sort(),
    ["Share", "Spin"],
    "Supply exactly the Share and Spin Team identities",
  );
  for (const id of Object.values(raw)) {
    assert.match(id, /^app_[a-zA-Z0-9_-]{1,96}$/);
    assert(
      !Object.values(original).includes(id),
      "An isolated App ID cannot identify a managed target",
    );
  }
  assert.notEqual(
    raw.Spin,
    raw.Share,
    "The two Apps require different identities",
  );
  return raw;
}
export function linkPair(name, manifest, cwd, ids) {
  const { fungi } = manifest;
  assert.equal(fungi.appId, original[name]);
  const other = peer(name);
  const file = join(cwd, "bundle/bridge.js");
  const source = readFileSync(file, "utf8");
  const key = JSON.stringify(original[other]);
  assert.equal(
    source.split(key).length,
    name === "Spin" ? 3 : 2,
    "Unexpected number of bridge targets",
  );
  assert(!source.includes(original[name]));
  assert(!source.includes(ids[other]));
  if (name === "Spin") {
    assert.deepEqual(fungi.app.calls, calls(original.Share));
    fungi.app.calls = calls(ids.Share);
  } else assert.equal(fungi.app.calls, undefined);
  fungi.appId = ids[name];
  writeFileSync(file, source.replaceAll(key, JSON.stringify(ids[other])));
}
async function inspect(dist) {
  const release = parseRelease(
    JSON.parse(readFileSync(join(dist, "release.json"))),
  );
  function get(ref) {
    assert.match(ref, /^artifact:[a-zA-Z0-9.-]+$/);
    return readFileSync(join(dist, "artifacts", ref.slice(9)));
  }
  await verifyRelease({ get }, release);
  const artifact = JSON.parse(get(release.artifact.artifactRef));
  const ui = JSON.parse(get(artifact.ui.artifactRef));
  const bridge = ui.assets.filter((a) => a.path === "/bridge.js");
  assert.equal(bridge.length, 1);
  return {
    release,
    artifact,
    ui,
    bridge: get(bridge[0].artifactRef).toString("utf8"),
  };
}
export async function auditPair(name, base, dist, ids, digest) {
  const before = await inspect(base),
    after = await inspect(dist);
  assert.equal(before.release.artifact.artifactDigest, digest);
  assert.equal(before.release.appId, original[name]);
  assert.equal(after.release.appId, ids[name]);
  assert.equal(
    after.artifact.backend.digest,
    before.artifact.backend.digest,
    "Backend changed",
  );
  const expected = structuredClone(before.artifact.declaration);
  if (name === "Spin") {
    assert.deepEqual(expected.calls, calls(original.Share));
    expected.calls = calls(ids.Share);
  }
  assert.deepEqual(
    after.artifact.declaration,
    expected,
    "Unexpected declaration or permission change",
  );
  const assets = (ui) =>
    ui.assets
      .filter((a) => a.path !== "/bridge.js")
      .map(({ artifactRef, ...rest }) => rest);
  assert.equal(after.ui.base, before.ui.base);
  assert.equal(after.ui.format, before.ui.format);
  assert.deepEqual(
    assets(after.ui),
    assets(before.ui),
    "Unexpected changes outside the two bridges",
  );
  const target = peer(name);
  assert.equal(
    after.bridge,
    before.bridge.replaceAll(
      JSON.stringify(original[target]),
      JSON.stringify(ids[target]),
    ),
  );
  assert.equal(
    after.bridge.split(JSON.stringify(ids[target])).length,
    name === "Spin" ? 3 : 2,
  );
  for (const id of Object.values(original)) assert(!after.bridge.includes(id));
  return after.release.artifact.artifactDigest;
}
