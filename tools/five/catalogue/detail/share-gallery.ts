export function mountCopyActions(piece: HTMLElement) {
  const copyStatus = piece.querySelector<HTMLElement>("[data-gallery-copy-status]");
  const linkFallback = piece.querySelector<HTMLInputElement>(
    "[data-gallery-copy-fallback]",
  );
  const postField = piece.querySelector<HTMLTextAreaElement>(
    "[data-gallery-post-field]",
  );
  const postStatus = piece.querySelector<HTMLElement>("[data-gallery-post-status]");
  const altField = piece.querySelector<HTMLInputElement>(
    "[data-gallery-alt-field]",
  );
  const altStatus = piece.querySelector<HTMLElement>("[data-gallery-alt-status]");
  const blueskyStatus = piece.querySelector<HTMLElement>("[data-gallery-bluesky-status]");
  let latestCopy = 0;

  async function copyText(
    value: string,
    field: HTMLInputElement | HTMLTextAreaElement,
    copiedMessage: string,
    manualMessage: string,
    status = copyStatus,
  ) {
    const attempt = ++latestCopy;
    if (linkFallback) linkFallback.hidden = true;
    if (postField) postField.hidden = true;
    if (altField) altField.hidden = true;
    if (copyStatus) copyStatus.textContent = "";
    if (postStatus) postStatus.textContent = "";
    if (altStatus) altStatus.textContent = "";
    if (blueskyStatus) blueskyStatus.textContent = "";
    try {
      await navigator.clipboard.writeText(value);
      if (status && attempt === latestCopy) status.textContent = copiedMessage;
    } catch {
      if (attempt !== latestCopy) return;
      field.value = value;
      field.hidden = false;
      field.focus();
      field.select();
      if (status) status.textContent = manualMessage;
    }
  }

  const copy = piece.querySelector<HTMLButtonElement>("[data-gallery-copy]");
  if (copy && linkFallback) {
    copy.hidden = false;
    copy.addEventListener("click", () => {
      const link = new URL(copy.dataset.galleryCopy!, location.origin).href;
      void copyText(link, linkFallback, "Link copied.", "Copy the selected link.");
    });
  }

  const caption = piece.querySelector<HTMLTextAreaElement>('[data-caption]');
  const copyCaption = piece.querySelector<HTMLButtonElement>('[data-copy-caption]');
  const captionFallback = piece.querySelector<HTMLTextAreaElement>('[data-caption-fallback]');
  const captionStatus = piece.querySelector<HTMLElement>('[data-caption-status]');
  if (caption && copyCaption && captionFallback && captionStatus) {
    copyCaption.hidden = false;
    caption.addEventListener('input', () => {
      captionFallback.hidden = true;
      captionStatus.textContent = '';
      copyCaption.disabled = !caption.value.trim();
    });
    copyCaption.addEventListener('click', () => {
      const text = [caption.value.trim(), copyCaption.dataset.credit, copyCaption.dataset.canonical]
        .filter(Boolean).join('\n\n');
      captionFallback.hidden = true;
      void copyText(text, captionFallback, 'Caption copied with credit and link.', 'Copy the selected caption.', captionStatus);
    });
  }

  const copyPost = piece.querySelector<HTMLButtonElement>(
    "[data-gallery-copy-post]",
  );
  if (copyPost && postField) {
    copyPost.hidden = false;
    copyPost.addEventListener("click", () =>
      void copyText(
        postField.value,
        postField,
        "Post brief copied.",
        "Copy the selected post brief.",
        postStatus,
      ));
  }

  const copyBluesky = piece.querySelector<HTMLButtonElement>("[data-gallery-copy-bluesky]");
  const blueskyField = piece.querySelector<HTMLTextAreaElement>("[data-gallery-bluesky-field]");
  if (copyBluesky && blueskyField) {
    copyBluesky.hidden = false;
    copyBluesky.addEventListener("click", () =>
      void copyText(
        blueskyField.value,
        blueskyField,
        "Bluesky draft copied.",
        "Copy the selected Bluesky draft.",
        blueskyStatus,
      ));
  }

  const copyAlt = piece.querySelector<HTMLButtonElement>(
    "[data-gallery-copy-alt]",
  );
  if (copyAlt && altField) {
    copyAlt.hidden = false;
    copyAlt.addEventListener("click", () =>
      void copyText(
        altField.value,
        altField,
        "Image alt text copied.",
        "Copy the selected image alt text.",
        altStatus,
      ));
  }
}
