// Never attach artwork by guessing from similar wheel labels.
get("undo-wheel").addEventListener("invite-artwork", ({ detail: value }) => {
  if (session || !matches(draftConfig(), value)) return;
  applyArtwork(value);
  updateWinner();
  status.textContent =
    "Share references active · " + value.pieces.length + " artworks";
});
