// Run only in a new loopback recovery directory, with no installed apps.
import assert from "node:assert/strict";
import fs from "node:fs";
import { resolve, join } from "node:path";
import { installations, key, url } from "../standard/trial-host.mjs";
import { installRelease } from "../standard/node_modules/@fungi.computer/oyster/dist/pack.js";
import {
  parseRelease,
  verifyRelease,
} from "../standard/node_modules/@fungi.computer/oyster/dist/host.js";
const read = (file) => JSON.parse(fs.readFileSync(file));
const directory = resolve(process.argv[2], "dist");
const receipt = read(resolve(process.argv[2], "receipt.json"));
const release = parseRelease(read(join(directory, "release.json")));
assert.equal(
  release.appId,
  read(new URL("./manifest.json", import.meta.url)).fungi.appId,
);
assert.equal(release.appId, receipt.appId);
assert.equal(release.releaseId, receipt.releaseId);
assert.equal(release.artifact.artifactDigest, receipt.releaseDigest);
assert.deepEqual(receipt.api, { rank: "read" });
assert.deepEqual(receipt.capabilities, []);
await verifyRelease(
  {
    get(ref) {
      assert.match(ref, /^artifact:[a-zA-Z0-9.-]+$/);
      return fs.readFileSync(join(directory, "artifacts", ref.slice(9)));
    },
  },
  release,
);
assert.deepEqual(await installations(), []);
const installationId = "top-nine";
const result = await installRelease({ url, key, directory, installationId });
assert(result.ok);
const rows = await installations();
assert.equal(rows.length, 1);
assert.equal(rows[0].installationId, installationId);
assert.equal(rows[0].status, "enabled");
assert.deepEqual(rows[0].release, release);
assert.deepEqual(rows[0].authority.approvedGrants, []);
console.log(installationId, release.releaseId, "enabled without grants");
