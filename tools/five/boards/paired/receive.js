window.receiveSpinBoard = async (params) => {
  if (review.open || !usable()) return;
  if (!Array.isArray(params) || !params.some((p) => p?.key === "board")) return;
  try {
    if (params.length !== 2) throw Error();
    const ids = params.find((p) => p.key === "board").value.split(",");
    const mode = params.find((p) => p.key === "mode").value;
    if (ids.length < 2 || !["wheel", "slots"].includes(mode)) throw Error();
    const incoming = window.makeMaestroBoard(ids, mode === "slots");
    await reviewSelection(() => window.withBoardPictures(incoming));
  } catch {
    status.textContent =
      "Check the picks in Share. Spin needs two to four different public artworks.";
  }
};
window.dispatchEvent(new Event("spin-board-ready"));
