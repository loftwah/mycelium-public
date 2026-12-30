let releaseDetail;
function mountArtworkDetail(x) {
  if (x.live || x.hiddenFromGallery) return;
  const image = review.querySelector("img");
  const piece = node(review, "div");
  piece.className = "archive-piece";
  piece.innerHTML = `
  <div class="piece-actions">
   <button type="button" data-gallery-focus-open hidden disabled>Focus mode</button>
   <button type="button" data-gallery-copy hidden>Copy link</button>
   <button type="button" data-gallery-copy-alt hidden>Copy image alt text</button>
  </div>
  <input data-gallery-copy-fallback aria-label="Artwork link" readonly hidden>
  <p role="status" data-gallery-copy-status></p>
  <input data-gallery-alt-field aria-label="Image alt text" readonly hidden>
  <p role="status" data-gallery-alt-status></p>
  <details>
   <summary>Write a caption</summary>
   <label>Caption<textarea data-caption rows="4" maxlength="1500"></textarea></label>
   <p>Copy adds the credit and artwork link. Edits stay here until you close this piece.</p>
   <button type="button" data-copy-caption hidden>Copy caption</button>
   <p role="status" data-caption-status></p>
   <textarea rows="6" data-caption-fallback readonly hidden aria-label="Credited caption"></textarea>
  </details>
  <dialog class="gallery-focus-dialog" data-gallery-focus>
   <header class="gallery-focus-bar"><div><p></p><h2></h2></div>
    <div class="gallery-focus-controls">
     <button type="button" data-focus-zoom aria-pressed="false">Zoom</button>
     <button type="button" data-focus-close autofocus>Close</button>
    </div>
   </header>
   <div class="gallery-focus-stage" data-focus-stage><img decoding="async" referrerpolicy="no-referrer"></div>
   <footer class="gallery-focus-footer"></footer>
  </dialog>`;
  const find = (key) => piece.querySelector("[data-" + key + "]");
  const canonical = "https://composer.loftwah.com/share/artwork/" + x.assetId;
  find("gallery-copy").dataset.galleryCopy = canonical;
  find("gallery-alt-field").value = x.alt;
  find("caption").value = x.caption || x.title;
  Object.assign(find("copy-caption").dataset, { canonical, credit: x.credit });
  const focus = find("gallery-focus"),
    button = find("gallery-focus-open"),
    full = focus.querySelector("img");
  focus.setAttribute("aria-label", "Focus mode: " + x.title);
  focus.querySelector("h2").textContent = x.title;
  focus.querySelector("p").textContent = x.project + " · " + x.credit;
  full.alt = x.alt;
  const footer = focus.querySelector("footer");
  const groups = [piece.querySelector(".piece-actions"), footer];
  const responses = [];
  const paint = () => {
    for (const b of responses) {
      const pressed = !!votes.get(x.assetId)?.[b.dataset.vote];
      b.disabled = voteBusy || voteVersion === null;
      b.setAttribute("aria-pressed", String(pressed));
      b.textContent =
        b.dataset.vote === "liked"
          ? pressed
            ? "Liked"
            : "Like"
          : "Not for me";
    }
  };
  for (const group of groups) {
    for (const key of ["liked", "less"]) {
      const b = node(group, "button");
      b.type = "button";
      b.dataset.vote = key;
      b.setAttribute(
        "aria-label",
        (key === "liked" ? "Like " : "Show less work like ") + x.title,
      );
      responses.push(b);
      b.onclick = async () => {
        const pending = changeVote(b, x, key);
        paint();
        await pending;
        paint();
        feedback.textContent = voteStatus.textContent;
        if (!focus.open)
          find("gallery-copy-status").textContent = voteStatus.textContent;
      };
    }
  }
  paint();
  const download = node(footer, "button");
  const feedback = node(footer, "output");
  download.type = "button";
  download.onclick = () => save.click();
  const sync = () => {
    const ready = image && !image.hidden && image.hasAttribute("src");
    button.disabled = !ready;
    if (ready && full.src !== image.src) full.src = image.src;
    if (!ready) full.removeAttribute("src");
    download.disabled = save.disabled || save.hidden;
    download.textContent = save.textContent;
    feedback.textContent = message.textContent;
  };
  const observer = new MutationObserver(sync);
  if (image)
    observer.observe(image, {
      attributes: true,
      attributeFilter: ["src", "hidden"],
    });
  for (const target of [save, message])
    observer.observe(target, {
      attributes: true,
      childList: true,
      subtree: true,
    });
  sync();
  const controller = new AbortController();
  mountKit(piece, x, canonical, controller.signal);
  mountImages(piece, x, canonical, controller.signal);
  mountCopyActions(piece);
  mountShareFocus(piece);
  // Isolate the original focus styles from the review dialog's compact controls.
  document.body.append(focus);
  releaseDetail = () => {
    controller.abort();
    observer.disconnect();
    focus.remove();
    releaseDetail = undefined;
  };
}
