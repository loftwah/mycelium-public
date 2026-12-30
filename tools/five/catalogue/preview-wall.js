// Only show a thumbnail after every checked part is available to this member.
// Do not assign it to full or pass it off as an original in a download.
const archivePreviews = /*archivePreviews*/ [];
function updatePreviews(flags) {
  if (
    typeof flags !== "string" ||
    flags.length !== archivePreviews.length ||
    /[^01]/.test(flags)
  )
    throw Error("Invalid preview index");
  for (const [i, row] of archivePreviews.entries()) {
    const x = items.get(row.id);
    if (!x || x.live || x.full) continue;
    if (flags[i] === "1") {
      x.previewFile = row;
      x.thumb = "./archive-preview/" + x.assetId + "." + row.ext;
      x.thumbHash = row.sha;
    } else if (x.previewFile) {
      delete x.previewFile;
      delete x.thumb;
      delete x.thumbHash;
    }
  }
}
let previewQueue = [],
  previewActive = 0;
const previewTasks = new Map();
const previewURLs = new Set();
function clearPreviews() {
  previewObserver.disconnect();
  for (const { controller } of previewTasks.values()) controller.abort();
  previewTasks.clear();
  previewQueue = [];
  for (const url of previewURLs) URL.revokeObjectURL(url);
  previewURLs.clear();
}
async function displayPreview({ img, controller, file }) {
  const { signal } = controller;
  try {
    const blob = await readArchiveFile(file, signal);
    if (signal.aborted || !img.isConnected) return;
    const url = URL.createObjectURL(blob);
    previewURLs.add(url);
    // The observer already gates visibility. Native lazy loading can reject
    // decode() before a blob has been scheduled in an embedded frame.
    img.loading = "eager";
    img.src = url;
    await img.decode();
    if (!signal.aborted) {
      img.width = img.naturalWidth;
      img.height = img.naturalHeight;
      img.dataset.archiveVerified = file.sha;
    }
  } catch {
    if (!signal.aborted && img.isConnected) {
      const note = document.createElement("span");
      note.textContent = "Open to retry preview";
      img.replaceWith(note);
    }
  } finally {
    previewTasks.delete(img);
  }
}
function pumpPreviews() {
  while (previewActive < 2 && previewQueue.length) {
    const job = previewQueue.shift();
    if (job.controller.signal.aborted || !job.img.isConnected) continue;
    previewActive++;
    displayPreview(job).finally(() => {
      previewActive--;
      pumpPreviews();
    });
  }
}
const previewObserver = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const job = previewTasks.get(entry.target);
      if (!job || job.queued) continue;
      job.queued = true;
      previewObserver.unobserve(job.img);
      previewQueue.push(job);
    }
    pumpPreviews();
  },
  { rootMargin: "320px" },
);
function showTile(img, x) {
  if (!x.previewFile) {
    img.src = x.thumb;
    return;
  }
  img.removeAttribute("src");
  img.removeAttribute("srcset");
  previewTasks.set(img, {
    img,
    file: x.previewFile,
    controller: new AbortController(),
  });
  previewObserver.observe(img);
}

// A portable board includes only the public thumbnails selected for this draw.
async function portableBoard(result) {
  const rows = result.pieces.map(({ id }) => items.get(id));
  if (!rows.some((x) => x.previewFile)) return result.file;
  const pictures = [];
  for (const x of rows) {
    if (!x.previewFile) {
      if (!x.thumb) throw Error();
      pictures.push(null);
      continue;
    }
    const blob = await readArchiveFile(x.previewFile);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let raw = "";
    for (let i = 0; i < bytes.length; i += 4096)
      raw += String.fromCharCode(...bytes.subarray(i, i + 4096));
    pictures.push(btoa(raw));
  }
  return { ...result.file, format: "maestro.artwork-board/2", pictures };
}
