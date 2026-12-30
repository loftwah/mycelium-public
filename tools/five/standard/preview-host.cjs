const assert = require("node:assert/strict");
const expected = require("./recovery.json").Share;
exports.open = async (b, rid, hasTouch = false) => {
  const { open, installations } = await import("./trial-host.mjs");
  const share = (await installations()).find(
    (r) => r.installationId === "maestro-share",
  );
  assert.equal(share.appId, expected.appId);
  assert.equal(share.release.artifact.artifactDigest, expected.digest);
  assert.equal(share.release.releaseId, rid);
  const { page, f } = await open(b, share.installationId, rid, hasTouch);
  await f.waitForFunction(() => typeof window.callShare === "function");
  const call = (m, input) =>
    f.evaluate(([m, input]) => window.callShare(m, input), [m, input]);
  assert.equal((await call("library", {})).owner, true);
  await f.locator("#see-archive").click();
  return { page, f, call };
};
