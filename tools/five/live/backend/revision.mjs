// Port of src/lib/share-catalogue-asset.ts, sha256Bytes and artworkRevision.
// An installation has no public original or preview URL. Both slots stay null.
// A live upload is immutable and has version 1. Replacing it creates a new ID.
export async function sha256Bytes(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export const hashJSON = (value) =>
  sha256Bytes(new TextEncoder().encode(JSON.stringify(value)));
export const artworkRevision = (artwork) =>
  hashJSON(["artwork", artwork.assetId, artwork.revisionSource]);
export async function approve(id, data, reviewedAt) {
  const revisionSource = JSON.stringify([
    data.sha256,
    1,
    null,
    null,
    reviewedAt,
  ]);
  const revision = await artworkRevision({ assetId: id, revisionSource });
  const item = { id, revision, ...data, reviewedAt };
  // An explicit ordering keeps textual corrections visible even when the file is unchanged.
  const record = await hashJSON([
    "share-live/1",
    id,
    revision,
    data.title,
    data.credit,
    data.alt,
    data.rights,
    data.sha256,
    data.mime,
    data.size,
    data.width,
    data.height,
    data.parts,
    reviewedAt,
  ]);
  return { ...item, record };
}
