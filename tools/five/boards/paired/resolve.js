// Read only exact thumbnail parts from the installed Share. Never follow a URL.
window.withBoardPictures = async (board) => {
  const pictures = [],
    missing = [];
  for (const [position, { id, title }] of board.pieces.entries()) {
    if (window.boardThumbs.has(id)) {
      pictures.push(null);
      continue;
    }
    const [size, digest] = index.get(id);
    let text = "";
    for (let offset = 0; offset < size; offset += 45000) {
      const r = await window.fetchBoardPart(digest, offset / 45000);
      if (r?.status === 403)
        throw Object.assign(Error(), { code: "CAPABILITY_DENIED" });
      if (r?.status === 404) {
        missing.push(
          "Pick " + (position + 1) + " · " + title + " (" + id + ")",
        );
        break;
      }
      if (
        r?.status !== 200 ||
        typeof r.bytes !== "string" ||
        r.bytes.length !== 4 * Math.ceil(Math.min(45000, size - offset) / 3)
      )
        reject();
      text += r.bytes;
    }
    pictures.push(text);
  }
  if (missing.length) {
    const message =
      missing.join(". ") +
      ". Share couldn’t verify the preview. Ask the owner to open Restore gallery previews in Maestro Share, choose a matching pack and repair each listed ID. Then try again. Your draft is unchanged.";
    throw Object.assign(Error(message), { code: "BOARD_PREVIEW_UNAVAILABLE" });
  }
  if (!pictures.some(Boolean)) return board;
  const file = { ...board.file, format: "maestro.artwork-board/2", pictures };
  return window.readBoardFile(new Blob([JSON.stringify(file)]));
};
