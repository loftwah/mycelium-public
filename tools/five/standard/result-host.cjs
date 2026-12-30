exports.open = async (browser, rid, touch) => {
  const { open, installations } = await import("./trial-host.mjs");
  const spin = (await installations()).find(
    (x) => x.installationId === "maestro-spin",
  );
  const pin = require("./recovery.json").Spin;
  if (
    spin.appId !== pin.appId ||
    spin.release.releaseId !== rid ||
    spin.release.artifact.artifactDigest !== pin.digest
  )
    throw Error("wrong release");
  return open(browser, "maestro-spin", rid, touch);
};
