import { key, url, installations } from "./trial-host.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
const { installRelease } =
  await import("./node_modules/@fungi.computer/oyster/dist/pack.js");
const { verifyRelease, parseRelease } =
  await import("./node_modules/@fungi.computer/oyster/dist/host.js");
const verified = JSON.parse(
  fs.readFileSync(new URL("./recovery.json", import.meta.url)),
);
const names = ["Linkarooie", "Share", "Spin", "Paperwork", "LDraw"];
const slug = (n) =>
  "maestro-" + (n === "Linkarooie" ? "profile" : n.toLowerCase());
const pending = [];
for (const n of names) {
  const directory = "releases/" + n;
  const release = parseRelease(
    JSON.parse(fs.readFileSync(directory + "/release.json")),
  );
  const info = verified[n];
  assert.equal(release.appId, info.appId);
  assert.equal(release.artifact.artifactDigest, info.digest);
  assert.equal(
    release.artifact.provenance.sourceRevision,
    info.capturedRevision,
  );
  const get = (ref) => {
    assert.match(ref, /^artifact:[a-zA-Z0-9.-]+$/);
    return fs.readFileSync(directory + "/artifacts/" + ref.slice(9));
  };
  await verifyRelease({ get }, release);
  const decl = JSON.parse(get(release.artifact.artifactRef)).declaration;
  assert.deepEqual(
    decl.capabilities,
    n === "Spin"
      ? ["apps.call", "apps.open"]
      : n === "Share"
        ? ["apps.open"]
        : [],
  );
  assert.deepEqual(
    decl.calls ?? [],
    n === "Spin"
      ? [{ appId: verified.Share.appId, methods: ["boardPreview"] }]
      : [],
  );
  pending.push({ directory, release, installationId: slug(n) });
}
const rows = await installations();
for (const r of rows)
  assert.deepEqual(
    r.release,
    pending.find((p) => p.installationId === r.installationId).release,
  );
for (const { directory, release, installationId } of pending) {
  if (!rows.some((r) => r.installationId === installationId)) {
    const res = await installRelease({ url, key, directory, installationId });
    console.log(installationId, res.status);
    if (!res.ok) {
      throw Error("Install failed for " + installationId);
    }
  }
  const active = (await installations()).find(
    (r) => r.installationId === installationId,
  );
  assert.deepEqual(active.release, release);
  assert.equal(active.status, "enabled");
  assert.deepEqual(
    active.authority.approvedGrants.map((g) => [g.capability, g.operations]),
    installationId === "maestro-spin"
      ? [
          [
            "apps.call",
            ["route:apps.call:" + verified.Share.appId + ":boardPreview"],
          ],
        ]
      : [],
  );
  console.log(
    active.installationId,
    active.instanceId,
    release.releaseId,
    active.authority.approvedGrants,
  );
}
