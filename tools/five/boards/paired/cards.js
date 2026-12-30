function archiveCard(tile, x, pickButton, compareButton, row) {
  if (
    x.live ||
    x.hiddenFromGallery ||
    x.assetId.startsWith("live-") ||
    !/^[a-z0-9][a-z0-9-]{0,127}$/.test(x.assetId)
  )
    return;
  const pin = example.querySelector("[data-pin]").cloneNode(true);
  const active = selected.has(x.assetId);
  pin.hidden = false;
  pin.classList.add("save-pick");
  pin.setAttribute("aria-label", "Shortlist " + x.title);
  pin.setAttribute("aria-pressed", String(active));
  pin.title = active ? "Remove from shortlist" : "Add to shortlist";
  pin.onclick = () => {
    pickButton.click();
    const replacement = document
      .getElementById(tile.id)
      ?.querySelector("[data-pin]");
    if (replacement) replacement.focus({ preventScroll: true });
    else if (!tile.isConnected) showResults();
  };
  row.replaceWith(pin);
  const actions = node(tile, "div");
  actions.className = "gallery-tile-reactions";
  const copy = example.querySelector("[data-send-piece]").cloneNode(true);
  const path = "/share/artwork/" + x.assetId;
  const url = "https://composer.loftwah.com" + path;
  copy.dataset.sendPiece = path;
  copy.setAttribute("aria-label", "Copy link to " + x.title);
  copy.hidden = false;
  actions.append(copy);
  const note = node(actions, "span");
  note.dataset.sendStatus = "";
  note.setAttribute("role", "status");
  let clear;
  copy.onclick = async () => {
    if (copy.disabled) return;
    clearTimeout(clear);
    copy.disabled = true;
    note.replaceChildren();
    try {
      await navigator.clipboard.writeText(url);
      note.textContent = "Copied";
      clear = setTimeout(() => note.replaceChildren(), 2000);
    } catch {
      note.textContent = "Copy this artwork link";
      const field = node(note, "input");
      field.type = "text";
      field.value = url;
      field.readOnly = true;
      field.setAttribute("aria-label", "Artwork link");
      field.focus();
      field.select();
      layoutWall();
    } finally {
      copy.disabled = false;
    }
  };
  const reactions = tile.querySelector(".share-quick-reaction");
  const feedback = reactions.querySelector("[data-artwork-feedback]");
  const icon = example.querySelector("[data-artwork-feedback] svg");
  if (icon) feedback.prepend(icon.cloneNode(true));
  actions.append(reactions);
  compareButton.type = "button";
  compareButton.className = "gallery-tile-action compare-piece";
  compareButton.title = compareButton.getAttribute("aria-label");
  const glyph = example.querySelector("[data-pin] svg").cloneNode(true);
  glyph.innerHTML =
    '<rect x="2" y="4" width="8" height="16" rx="2"/><rect x="14" y="4" width="8" height="16" rx="2"/>';
  compareButton.prepend(glyph);
  actions.append(compareButton);
}
const boardButton = document.querySelector(".open-board");
function updateShortcut() {
  const eligible =
    selected.size > 0 &&
    selected.size <= 4 &&
    [...selected].every((id) => {
      const x = items.get(id);
      return x && !x.live && !x.hiddenFromGallery && !id.startsWith("live-");
    });
  boardButton.hidden = !eligible;
  boardButton.textContent = "Shortlist · " + selected.size + " / 4";
  boardButton.onclick = () => {
    if (busy) return;
    const launcher = find("open-board");
    launcher?.click();
    if (find("board-picks")?.closest("dialog")?.open)
      find("board-picks").click();
  };
}
css.textContent += `
.gallery-tile-reactions [data-send-status] input {display:block;box-sizing:border-box;width:100%;font-size:16px}
.gallery-tile-reactions .compare-piece[aria-pressed=true] svg{fill:currentColor}
.gallery-tile-reactions [data-send-status]:not(:empty){flex-basis:100%;min-width:0;font-size:14px}
.gallery-tile-reactions button{background:none;border:0;color:inherit;cursor:pointer;padding:0}
`;
