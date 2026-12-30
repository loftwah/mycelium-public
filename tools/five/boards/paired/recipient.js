// A public artwork URL names an archive item. Never fetch the supplied address.
const artworkLink =
  /^https:\/\/composer\.loftwah\.com\/share\/artwork\/([a-z0-9][a-z0-9-]{0,127})(?:\?share=([a-f0-9]{16}))?$/;
const linkField = get("link");
const reviewButton = get("review");
const reviewBoard = reviewButton.onclick;
linkField.placeholder = "Paste an artwork or board link";
panel.querySelector('label[for="board-link"]').textContent =
  "Open a Maestro artwork or board";
q.placeholder = "Find artwork or paste a link";

function openPiece(raw) {
  const match = artworkLink.exec(raw);
  if (!match) return false;
  const [, id, revision] = match;
  check([id]);
  const item = items.get(id);
  open(item);
  if (revision) {
    const note = node(review, "p");
    note.setAttribute("role", "status");
    review.prepend(note);
    note.textContent = "Checking the link against this archive…";
    window
      .archiveShareURL(raw.split("?")[0], item)
      .then((url) => {
        if (!note.isConnected) return;
        note.textContent =
          url === raw
            ? "The title, description and image address match this link. Live availability hasn’t been checked."
            : "The shared details differ from this archive. You’re viewing the installed copy.";
      })
      .catch(() => {
        note.textContent =
          "Showing the installed copy. The shared details couldn’t be checked.";
      });
  }
  return true;
}
reviewButton.onclick = () => {
  if (working || busy || dlg.open) return;
  dismiss();
  const raw = linkField.value.trim();
  if (raw.startsWith("https://composer.loftwah.com/share?board="))
    return reviewBoard();
  try {
    if (openPiece(raw)) {
      say("Opened the artwork. Your board is unchanged.", "review");
      return;
    }
  } catch {}
  say(
    "Use a public Maestro artwork or board link from this archive.",
    "review",
  );
};
linkField.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.isComposing) {
    e.preventDefault();
    reviewButton.click();
  }
});
function receiveLink(raw) {
  if (busy || working || panel.open || document.querySelector("dialog[open]"))
    return;
  clearTimeout(timer);
  try {
    if (openPiece(raw)) return;
  } catch {}
  // Preview without auto-filling an empty board from the existing shortlist.
  panel.showModal();
  draw();
  linkField.value = raw.length <= linkField.maxLength ? raw : "";
  reviewButton.click();
}
const looksLikeLink = (s) =>
  /^https:\/\/composer\.loftwah\.com\/share(?:\/artwork\/|\?board=)/.test(s);
// Read only a user paste, before maxlength clips the URL. Preserve the old filter.
q.addEventListener("paste", (e) => {
  const raw = e.clipboardData?.getData("text/plain")?.trim();
  if (
    !raw ||
    !looksLikeLink(raw) ||
    (q.value && (q.selectionStart !== 0 || q.selectionEnd !== q.value.length))
  )
    return;
  e.preventDefault();
  receiveLink(raw);
});
form.addEventListener(
  "submit",
  (e) => {
    const raw = q.value.trim();
    if (!looksLikeLink(raw)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    receiveLink(raw);
  },
  true,
);
