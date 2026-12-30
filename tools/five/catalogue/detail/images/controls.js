import refs from "./images/refs.json";
import { currentShareURL } from "./images/page-share-url.mjs";
import { composerPageTitle } from "./images/title.mjs";

async function mountImages(piece, x, canonical, signal) {
  const more = node(piece, "details");
  more.innerHTML = `<summary>More sharing options</summary>
 <div class="piece-actions" data-gallery-image>
 <button type="button" data-gallery-copy-image hidden>Copy image</button>
 <button type="button" data-gallery-share-image hidden>Share image</button>
 <button type="button" data-gallery-native hidden>Share link</button></div>
 <p role="status" data-gallery-image-status></p>`;
  const actions = more.querySelector("[data-gallery-image]");
  const url =
    "https://composer.loftwah.com/api/share-artwork-download?" +
    new URLSearchParams({
      id: x.assetId,
      file: "preview",
      revision: x.revision,
    });
  Object.assign(actions.dataset, { galleryImage: url, assetId: x.assetId });
  const link = actions.querySelector("[data-gallery-native]");
  if (typeof navigator.share === "function") {
    currentShareURL(canonical, composerPageTitle(x.title), x.alt, x.previewUrl)
      .then((href) => {
        if (signal.aborted) return;
        link.dataset.galleryNative = href;
        link.hidden = false;
        link.onclick = async () => {
          try {
            await navigator.share({ title: x.title, url: href });
          } catch (error) {
            if (error.name !== "AbortError")
              piece.querySelector("[data-gallery-copy-status]").textContent =
                "Use Copy link to share this artwork.";
          }
        };
      })
      .catch(() => {
        link.hidden = true;
      });
  }
  const same = x.original.url === x.previewUrl;
  const installed = same && (x.archiveFile || x.full);
  const source = node(piece, "div");
  const controls = node(piece, "div");
  controls.innerHTML = cropPanel;
  controls
    .querySelector("canvas")
    .setAttribute("aria-label", "Crop preview of " + x.title);
  const type = { jpg: "image/jpeg", webp: "image/webp", png: "image/png" }[
    new URL(x.previewUrl).pathname.split(".").pop()
  ];
  const check = async (blob) => {
    if (!blob?.size || blob.size > 32 * 1024 * 1024) throw Error();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const ref = refs[x.assetId];
    const valid = same
      ? await originalMatches(x, bytes)
      : await fileMatches(
          x.previewUrl,
          bytes,
          typeof ref === "string" ? ref : null,
          ref,
        );
    if (!valid) throw Error();
    return new Blob([bytes], { type });
  };
  function enable(selected) {
    const loadPreview = async (request, opts) => {
      if (request !== url) throw Error();
      opts.signal.throwIfAborted();
      let blob = selected;
      if (!blob && x.archiveFile)
        blob = await window.readInstalledArtwork(x, opts.signal);
      if (!blob && x.full && same) {
        const r = await fetch(x.full, { ...opts, credentials: "same-origin" });
        if (!r.ok) throw Error();
        blob = await r.blob();
      }
      const verified = selected || (await check(blob));
      opts.signal.throwIfAborted();
      return new Response(verified);
    };
    mountArtworkImageActions(piece, signal, loadPreview);
    mountPalette(piece, x, canonical, signal, (opts) => loadPreview(url, opts));
    // Keep the download inside the tap. A delayed canvas callback can outlive
    // user activation in the embedded frame. The largest preset is 1080×1920.
    const panel = controls.querySelector("[data-frame]");
    const save = panel.querySelector("button");
    save.onclick = async () => {
      const canvas = panel.querySelector("canvas");
      const message = panel.querySelector("[role=status]");
      if (signal.aborted || canvas.hidden) return;
      save.disabled = true;
      try {
        const size = canvas.width + "x" + canvas.height;
        if (
          ![
            "1080x1080",
            "1080x1350",
            "1080x1920",
            "1200x630",
            "1600x900",
          ].includes(size)
        )
          throw Error();
        const png = canvas.toDataURL("image/png");
        if (!png.startsWith("data:image/png;base64,")) throw Error();
        const binary = atob(png.slice(22));
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
        await window.saveToHost(
          x.assetId + "-" + size + ".png",
          new Blob([bytes], { type: "image/png" }),
        );
      } catch {
        message.textContent = "PNG export failed. Try a smaller size.";
      } finally {
        save.disabled = false;
      }
    };
  }
  if (installed) {
    enable();
    return;
  }
  const notice = node(source, "p", "Checking the installed preview…");
  notice.setAttribute("role", "status");
  try {
    let blob;
    if (
      x.sheetPreview === "./workshop-preview.jpg" &&
      x.assetId === "it-kept-working"
    ) {
      const r = await fetch(x.sheetPreview, {
        signal,
        credentials: "same-origin",
      });
      if (!r.ok) throw Error();
      blob = await r.blob();
    } else if (!same && !x.live)
      blob = await restoredPreview(x.assetId, signal);
    if (blob) {
      const verified = await check(blob);
      if (signal.aborted) return;
      enable(verified);
      source.remove();
      return;
    }
    notice.remove();
  } catch {
    notice.textContent =
      "Could not verify the installed preview. Reopen the artwork to retry or choose the exact file.";
  }
  if (signal.aborted) return;
  const a = node(source, "a", "Download preview for cropping and sharing");
  Object.assign(a, { href: url, rel: "noopener noreferrer", target: "_blank" });
  const input = node(
    node(
      source,
      "label",
      "Choose the Maestro preview to crop a copy or share the image.",
    ),
    "input",
  );
  input.type = "file";
  input.accept = type;
  input.dataset.previewInput = "";
  const status = node(source, "p");
  status.setAttribute("role", "status");
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    input.disabled = true;
    status.textContent = "Checking preview…";
    try {
      const blob = await check(file);
      if (signal.aborted) return;
      enable(blob);
      source.remove();
    } catch {
      status.textContent =
        "This file does not match the preview. Download the preview for this artwork and try again.";
      input.value = "";
      input.disabled = false;
    }
  };
}
