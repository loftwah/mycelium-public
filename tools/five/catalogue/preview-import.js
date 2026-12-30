const previewPanel = node(nav, "details");
previewPanel.hidden = true;
previewPanel.id = "preview-restore";
node(previewPanel, "summary", "Restore gallery previews");
node(
  previewPanel,
  "p",
  "Choose a Share preview pack for this archive. Only matching public thumbnails can be restored. They become visible to members of this installation. Original files and private uploads stay separate.",
);
const previewInput = node(previewPanel, "input");
previewInput.type = "file";
previewInput.accept = ".share-previews";
previewInput.setAttribute("aria-label", "Share preview pack");
previewInput.style.maxWidth = "100%";
const repairLabel = node(
  previewPanel,
  "label",
  "Artwork ID (leave blank to restore all missing previews)",
);
repairLabel.style.display = "block";
const repairId = node(repairLabel, "input");
repairId.type = "text";
repairId.placeholder = "woodhouse-art-1326";
repairId.autocomplete = "off";
repairId.spellcheck = false;
repairId.style.cssText =
  "display:block;box-sizing:border-box;width:100%;max-width:26em;min-height:44px;font-size:16px";
const previewSummary = node(previewPanel, "output");
previewSummary.setAttribute("role", "status");
const previewStart = node(previewPanel, "button", "Restore previews");
const previewCancel = node(previewPanel, "button", "Stop");
previewStart.type = previewCancel.type = "button";
previewStart.disabled = previewCancel.hidden = true;
repairId.oninput = () => {
  previewStart.textContent = repairId.value.trim()
    ? "Repair preview"
    : "Restore previews";
  if (!previewBusy && checkedPack)
    previewMessage(
      repairId.value.trim()
        ? "Only this ID will be checked and restored."
        : "Restore missing previews from this pack.",
    );
};
let checkedPack,
  previewBusy = false,
  stopPreview = false;
function previewMessage(value) {
  previewSummary.textContent = value;
}
async function checkedPreviewBytes(file, offset, row) {
  const bytes = await file.slice(offset, offset + row.size).arrayBuffer();
  if (bytes.byteLength !== row.size || (await sha(bytes)) !== row.sha)
    throw Error();
  return new Uint8Array(bytes);
}
previewInput.onchange = async () => {
  if (previewBusy) return;
  checkedPack = null;
  previewStart.disabled = true;
  previewMessage("");
  const file = previewInput.files[0];
  if (!file) return;
  previewInput.disabled = previewBusy = true;
  try {
    if (
      file.size > archivePreviews.reduce((n, r) => n + 4 + r.size, 8) ||
      file.size < 13
    )
      throw Error();
    if ((await file.slice(0, 8).text()) !== "SHAREPV1") throw Error();
    const records = [],
      seen = new Set();
    for (let start = 8; start < file.size;) {
      const slot = new DataView(
        await file.slice(start, start + 4).arrayBuffer(),
      ).getUint32(0);
      const row = archivePreviews[slot];
      if (!row || seen.has(slot)) throw Error();
      seen.add(slot);
      start += 4;
      await checkedPreviewBytes(file, start, row);
      records.push({ slot, row, start });
      start += row.size;
      if (records.length % 50 === 0)
        previewMessage("Checked " + records.length + " previews…");
    }
    checkedPack = { file, records };
    previewMessage(
      records.length +
        (repairId.value.trim()
          ? " verified. Choose Repair preview to check the selected ID."
          : " verified. Choose Restore previews to add any missing images."),
    );
    previewStart.disabled = false;
  } catch {
    previewMessage(
      "Pack could not be verified. Choose a complete pack from this archive.",
    );
    previewInput.value = "";
  } finally {
    previewInput.disabled = previewBusy = false;
  }
};
previewCancel.onclick = () => {
  stopPreview = true;
  previewCancel.disabled = true;
};
previewStart.onclick = async () => {
  if (!checkedPack || previewBusy || previewPanel.hidden) return;
  const target = repairId.value.trim();
  const { file } = checkedPack;
  const records = target
    ? checkedPack.records.filter((x) => x.row.id === target)
    : checkedPack.records;
  if (!records.length) {
    previewMessage(
      "This ID isn’t in the selected pack. Check the artwork ID and the pack.",
    );
    return;
  }
  repairId.disabled = true;
  previewStart.disabled = previewBusy = previewInput.disabled = true;
  previewCancel.hidden = stopPreview = previewCancel.disabled = false;
  previewMessage("Checking saved previews…");
  let n = 0;
  try {
    const state = await archiveRead("archiveImages", {});
    if (
      state.status !== 200 ||
      state.previews?.length !== archivePreviews.length
    )
      throw Error();
    let next = 0;
    async function worker() {
      try {
        while (!stopPreview && next < records.length) {
          const { slot, row, start } = records[next++];
          if (stopPreview) break;
          if (target || state.previews[slot] !== "1") {
            const bytes = await checkedPreviewBytes(file, start, row);
            for (let offset = 0; offset < bytes.length; offset += 45000) {
              if (stopPreview) break;
              const part = bytes.subarray(offset, offset + 45000);
              let raw = "";
              for (let i = 0; i < part.length; i += 4096)
                raw += String.fromCharCode(...part.subarray(i, i + 4096));
              const response = await archiveRead("installArchivePart", {
                digest: row.sha,
                index: offset / 45000,
                bytes: btoa(raw),
              });
              if (response.status !== 200) throw Error();
            }
            if (stopPreview) break;
          }
          previewMessage(++n + " of " + records.length + " previews checked.");
        }
      } catch (error) {
        stopPreview = true;
        throw error;
      }
    }
    const workers = await Promise.allSettled([worker(), worker(), worker()]);
    if (workers.some((x) => x.status === "rejected")) throw Error();
    const final = await archiveRead("archiveImages", {});
    if (
      final.status !== 200 ||
      final.previews?.length !== archivePreviews.length
    )
      throw Error();
    if (target) {
      if (stopPreview) {
        previewMessage("Repair stopped. Choose Repair preview to try again.");
        return;
      }
      previewCancel.disabled = true;
      const { row, slot } = records[0];
      if (final.previews[slot] !== "1") throw Error();
      await readArchiveFile(row);
      previewMessage(
        "Verified " + row.id + ". Review the invitation again in Spin.",
      );
      return;
    }
    const total = records.filter((x) => final.previews[x.slot] === "1").length;
    if (!stopPreview && total !== records.length) throw Error();
    previewMessage(
      total === records.length
        ? total + " previews ready."
        : "Stopped. " +
            total +
            " of " +
            records.length +
            " ready. Choose Restore previews to continue.",
    );
  } catch {
    previewMessage(
      target
        ? "Couldn’t verify the saved preview. Check the pack and choose Repair preview again."
        : "Restore interrupted. Choose Restore previews again to continue from the last complete image.",
    );
  } finally {
    await refreshArchive();
    repairId.disabled = false;
    previewCancel.hidden = true;
    previewInput.disabled = previewBusy = previewStart.disabled = false;
  }
};
