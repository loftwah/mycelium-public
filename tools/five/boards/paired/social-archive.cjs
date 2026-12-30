// Mirror Maestro's spin-archive-links.ts against the frozen build input.
// Do not advertise the legacy ZIP after an original is withdrawn or changed.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { createHash } = require("node:crypto");
const hash = (data) => createHash("sha256").update(data).digest("hex");
const archivePath = "/campaign/spin/arcade/spin-arcade.zip";
function available(
  root,
  gallery = require("../../share/src/lib/spin-share-20261127.json"),
) {
  const records = gallery.filter(
    (a) =>
      a.visibility === "public" &&
      !a.hiddenFromGallery &&
      a.id.startsWith("composer-spin-arcade-"),
  );
  if (
    hash(JSON.stringify(records)) !==
    "8d4042b59379eb0d5241626ed3d3de83a57d7b79eb12ca815056ef27c3391f4f"
  )
    return false;
  const matches = (path, expected) => {
    try {
      return hash(readFileSync(join(root, "public", path))) === expected;
    } catch (error) {
      if (error.code === "ENOENT") return false;
      throw error;
    }
  };
  return (
    records.every((a) =>
      [a.original, ...(a.formats ?? [])].every((f) =>
        matches(new URL(f.url).pathname, f.sha256),
      ),
    ) &&
    matches(
      archivePath,
      "e8187c42b44200c50ba9dfd01219620a59be8db270bd0cf5c2c19429cf4a7cf1",
    )
  );
}
module.exports = { archivePath, available };
