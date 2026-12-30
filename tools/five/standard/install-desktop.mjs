// Only for the isolated 0.105.0 recovery installation.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { installations, url, key } from "./trial-host.mjs";
import { installRelease } from "./node_modules/@fungi.computer/oyster/dist/pack.js";
import {
  parseRelease,
  verifyRelease,
} from "./node_modules/@fungi.computer/oyster/dist/host.js";

const pinned = JSON.parse(
  readFileSync(new URL("./recovery.json", import.meta.url)),
);
const directory = process.argv[2];
const release = parseRelease(
  JSON.parse(readFileSync(join(directory, "release.json"))),
);
assert.equal(release.appId, "app_tourtois");
assert.equal(
  release.artifact.provenance.sourceRevision,
  "git:c5224b2a4304da83cd4719a9001dff4cd2df9e7e",
);
assert.equal(
  release.artifact.artifactDigest,
  "sha256:03f4afc106eb248350b3b73566e21e473198207527ab55bccc2ea0a4a4167733",
);
await verifyRelease(
  {
    get(ref) {
      assert.match(ref, /^artifact:[a-zA-Z0-9.-]+$/);
      return readFileSync(join(directory, "artifacts", ref.slice(9)));
    },
  },
  release,
);
const rows = await installations();
const known = rows.filter((r) => r.installationId !== "tourtois");
assert.equal(known.length, 5);
for (const expected of Object.values(pinned)) {
  const row = known.find((r) => r.appId === expected.appId);
  assert.equal(row.status, "enabled");
  assert.equal(row.release.artifact.artifactDigest, expected.digest);
}
if (rows.length === 5) {
  const response = await installRelease({
    url,
    key,
    directory,
    installationId: "tourtois",
    defaultApp: true,
    firstRunUiCheck: true,
  });
  assert(response.ok, "Tourtois install failed " + response.status);
}
const desktop = (await installations()).find(
  (x) => x.installationId === "tourtois",
);
assert.deepEqual(desktop.release, release);
assert.equal(desktop.status, "enabled");
assert.deepEqual(
  desktop.authority.approvedGrants.map((x) => x.capability).sort(),
  ["app.storage", "team.shell"],
);
console.log("Verified desktop", desktop.release.releaseId);
