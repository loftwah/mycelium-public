// The imported file supplies bytes only. Resolve IDs, titles and digests locally.
(() => {
  const index = new Map(/*pictureIndex*/ []);
  const reject = () => {
    throw Error("Invalid artwork board");
  };
  window.readBoardFile = async (input) => {
    if (input.size > 4 * 1024 * 1024) reject();
    const file = JSON.parse(await input.text());
    if (file?.format !== "maestro.artwork-board/2") {
      if (input.size > 65536) reject();
      return window.resolveMaestroBoard(file);
    }
    const { pictures, ...refs } = file;
    const board = window.resolveMaestroBoard({
      ...refs,
      format: "maestro.artwork-board/1",
    });
    if (!Array.isArray(pictures) || pictures.length !== board.pieces.length)
      reject();
    const images = new Map();
    for (const [i, { id }] of board.pieces.entries()) {
      const expected = index.get(id);
      const encoded = pictures[i];
      if (encoded === null && window.boardThumbs.has(id)) continue;
      if (!expected || typeof encoded !== "string") reject();
      const [size, sha, ext] = expected;
      if (encoded.length !== 4 * Math.ceil(size / 3)) reject();
      const binary = atob(encoded);
      if (binary.length !== size || btoa(binary) !== encoded) reject();
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      if (
        Array.from(new Uint8Array(digest), (b) =>
          b.toString(16).padStart(2, "0"),
        ).join("") !== sha
      )
        reject();
      const type = ext === "jpg" ? "image/jpeg" : "image/" + ext;
      images.set(id, "data:" + type + ";base64," + encoded);
    }
    if (!images.size) reject();
    return { ...board, images };
  };
})();
