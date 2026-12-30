// stage.mjs injects the upstream canvas and ZIP implementation at build time.
window.installSheets = ({ panel, get, items, check, ids, privateOptions }) => {
  const region = document.createElement("div");
  region.className = "bd-keys";
  region.style.cssText =
    "margin-top:14px;padding-top:12px;border-top:1px solid #63666b";
  region.innerHTML =
    '<button type="button" id="sheet-save" aria-describedby="sheet-info" style="background:#c5ff47">Download contact sheet</button><button type="button" id="sheet-stop" hidden>Cancel export</button><p id="sheet-info" role="status" style="flex:1 1 220px"></p>';
  get("export").append(region);
  const [save, stop, status] = region.children;
  let active;
  function reset() {
    active?.abort();
    active = null;
    stop.hidden = true;
    save.disabled = true;
  }
  function file(id) {
    const x = items.get(id);
    if (
      !x ||
      x.hiddenFromGallery ||
      x.live ||
      !x.full ||
      !x.original ||
      (x.original.url !== x.previewUrl &&
        !(
          x.assetId === "it-kept-working" &&
          x.sheetPreview === "./workshop-preview.jpg" &&
          /^[a-f0-9]{64}$/.test(x.sheetHash)
        )) ||
      !/^\.\/[a-zA-Z0-9_./-]+$/.test(x.full) ||
      x.full.includes("..") ||
      !/^[a-f0-9]{64}$/.test(x.original.sha256)
    )
      return;
    return x;
  }
  function update(board) {
    const missing = board.pieces.filter((p) => !file(p.id));
    save.disabled = !!missing.length;
    status.textContent = missing.length
      ? "Preview missing for " +
        missing.map((p) => p.title).join(", ") +
        ". Copy the link to try the full board in Maestro."
      : "Archive copy · JPEG, credits and source records. Check current availability in Maestro before sharing.";
  }
  privateSheet({ ...privateOptions, items, archive: file });
  stop.onclick = () => active?.abort();
  save.onclick = async () => {
    if (active || save.disabled) return;
    const job = (active = new AbortController());
    save.disabled = true;
    stop.hidden = false;
    stop.focus();
    const progress = (text) => {
      if (active === job) status.textContent = text;
    };
    try {
      const board = check(ids());
      const blob = await render(board, file, job.signal, progress);
      job.signal.throwIfAborted();
      if (!panel.open || check(ids()).url !== board.url) return;
      stop.hidden = true;
      progress("Saving the ZIP…");
      await window.saveToHost("maestro-contact-sheet.zip", blob);
      progress(
        "Check Downloads for maestro-contact-sheet.zip. Your notes stay out of the ZIP.",
      );
    } catch {
      progress(
        job.signal.aborted
          ? "Export cancelled."
          : "Could not verify or save every preview. Try again or copy the link to Maestro.",
      );
    } finally {
      if (active === job) {
        active = null;
        save.disabled = false;
        if (
          panel.open &&
          (document.activeElement === stop ||
            document.activeElement === document.body)
        )
          save.focus();
        stop.hidden = true;
      }
    }
  };
  return { reset, update };
};
async function render(board, file, signal, progress, library = null) {
  const ids = board.pieces.map((p) => p.id);
  const expected = new Map();
  const sources = board.pieces.map(({ id, revision, title, credit, alt }) => {
    const x = file(id);
    if (!x || x.revision !== revision) throw Error();
    expected.set(id, x.sheetHash ?? x.original.sha256);
    return {
      id,
      title,
      credit,
      alt,
      sourceUrl: x.sourceUrl ?? null,
      ...(library
        ? {
            rights: x.live ? x.rights : null,
            record: x.record,
            origin: x.live ? "oyster" : "archive",
          }
        : {}),
      canonical: x.live
        ? null
        : "https://composer.loftwah.com/share/artwork/" + id,
      revision,
    };
  });
  const preview = async (params, signal) => {
    const x = file(params.get("id"));
    if (!x || x.revision !== params.get("revision")) throw Error();
    if (x.live) {
      if (!library) throw Error();
      const blob = await library.sheetImage(x, signal);
      signal.throwIfAborted();
      return new Response(blob, { headers: { "Content-Type": blob.type } });
    }
    if (x.archiveFile)
      return new Response(await window.readInstalledArtwork(x, signal));
    const r = await fetch(x.sheetPreview ?? x.full, {
      cache: "no-store",
      redirect: "error",
      signal,
    });
    if (!r.ok) throw Error();
    return r;
  };
  throw Error("Renderer missing");
}
