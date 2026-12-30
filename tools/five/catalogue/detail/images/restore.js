// Match by content. Many distinct artworks use the same filename.
function mountDetailRestore(nav, data, originals = false) {
  const section = node(nav, "details");
  section.id = originals ? "original-restore" : "detail-restore";
  section.hidden = true;
  node(
    section,
    "summary",
    originals
      ? "Restore original artwork files"
      : "Restore previews for crops and colours",
  );
  node(
    section,
    "p",
    originals
      ? "Choose original Woodhouse artwork you have permission to share. Only files matching this catalogue go to the installation. Members can download them and use them in post kits. Check for withdrawn work first."
      : "Choose Maestro preview files. Restore checks each picture before sending it to this installation. Members can use matching public artwork for crops and colour studies. Other files stay on this device.",
  );
  const files = node(section, "input");
  files.multiple = true;
  files.type = "file";
  files.setAttribute(
    "aria-label",
    originals ? "Woodhouse originals" : "Maestro artwork previews",
  );
  files.style.maxWidth = "100%";
  const start = node(
    section,
    "button",
    originals ? "Restore selected originals" : "Restore selected previews",
  );
  const stop = node(section, "button", "Stop");
  const status = node(section, "output");
  status.setAttribute("role", "status");
  start.type = stop.type = "button";
  start.disabled = stop.hidden = true;
  let stopped = false;
  files.onchange = () => {
    start.disabled = !files.files.length;
    status.textContent = "";
  };
  stop.onclick = () => {
    stopped = true;
    stop.disabled = true;
  };
  start.onclick = async () => {
    if (section.hidden || start.disabled || !files.files.length) return;
    const byHash = new Map();
    for (const x of data) {
      if (
        x.live ||
        !x.previewUrl ||
        new URL(x.previewUrl).origin !== "https://woodhouse.loftwah.com"
      )
        continue;
      if (originals) {
        const key = originalDigests[x.assetId] ?? objects[x.assetId]?.[1];
        if (
          key &&
          !x.hiddenFromGallery &&
          x.original &&
          new URL(x.original.url).origin === "https://woodhouse.loftwah.com"
        )
          byHash.set(key, [...(byHash.get(key) || []), x.assetId]);
        continue;
      }
      const ref = refs[x.assetId];
      const key = Array.isArray(ref)
        ? ref[1]
        : new URL(x.previewUrl).pathname.match(/-([0-9a-f]{16})\.\w+$/)?.[1];
      if (key) byHash.set(key, [...(byHash.get(key) || []), x.assetId]);
    }
    files.disabled = start.disabled = true;
    stopped = stop.hidden = stop.disabled = false;
    let skipped = 0;
    const ready = new Set();
    try {
      for (const file of files.files) {
        if (stopped) break;
        status.textContent = ready.size + " ready. Checking next file…";
        if (!file.size || file.size > 33554432) {
          skipped++;
          continue;
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        const digest = await sha256Hex(bytes);
        const ids =
          byHash.get(originals ? digest : digest.slice(0, 16)) ||
          byHash.get(await gitObject(bytes));
        if (!ids) {
          skipped++;
          continue;
        }
        for (const asset of ids) {
          const id = originals ? "original/" + asset : asset;
          if (stopped || ready.has(id)) continue;
          const ref = originals ? objects[asset] : refs[id];
          if (Array.isArray(ref) && ref[0] !== bytes.length) {
            skipped++;
            continue;
          }
          const confirm = async () => {
            if (originals) {
              const copy = await restoredPreview(
                id,
                new AbortController().signal,
              );
              if (
                !copy ||
                copy.size !== bytes.length ||
                (await sha256Hex(new Uint8Array(await copy.arrayBuffer()))) !==
                  digest
              )
                throw Error();
            }
            ready.add(id);
          };
          const prior = await window.callShare("readDetailPart", {
            id,
            index: 0,
          });
          if (prior.status === 200 && prior.digest === digest) {
            await confirm();
            continue;
          }
          if (prior.status !== 404) throw Error();
          for (let offset = 0; offset < bytes.length; offset += 45000) {
            if (stopped) break;
            let text = "";
            for (const byte of bytes.subarray(offset, offset + 45000))
              text += String.fromCharCode(byte);
            const result = await window.callShare("installDetailPart", {
              id,
              index: offset / 45000,
              digest,
              size: bytes.length,
              bytes: btoa(text),
            });
            if (result.status !== 200) throw Error();
            if (offset + 45000 >= bytes.length) await confirm();
          }
        }
      }
      status.textContent =
        (stopped ? "Stopped. " : "") +
        ready.size +
        " ready. " +
        skipped +
        " unmatched files skipped.";
    } catch {
      status.textContent =
        "Restore interrupted. " +
        ready.size +
        " ready. Retry with the same files.";
    } finally {
      files.disabled = start.disabled = false;
      stop.hidden = true;
    }
  };
  return section;
}
async function restoredPreview(id, signal) {
  const first = await archiveRead("readDetailPart", { id, index: 0 }, signal);
  if (first.status === 404) return null;
  if (
    first.status !== 200 ||
    !Number.isSafeInteger(first.size) ||
    first.size <= 0 ||
    first.size > 33554432
  )
    throw Error();
  const bytes = new Uint8Array(first.size);
  for (let offset = 0; offset < bytes.length; offset += 45000) {
    signal.throwIfAborted();
    const part = offset
      ? await archiveRead(
          "readDetailPart",
          { id, index: offset / 45000 },
          signal,
        )
      : first;
    if (
      part.status !== 200 ||
      part.digest !== first.digest ||
      part.size !== bytes.length
    )
      throw Error();
    const raw = atob(part.bytes);
    if (raw.length !== Math.min(45000, bytes.length - offset)) throw Error();
    for (let i = 0; i < raw.length; i++) bytes[offset + i] = raw.charCodeAt(i);
  }
  if ((await sha256Hex(bytes)) !== first.digest) throw Error();
  return new Blob([bytes]);
}
