// Enter a public draft without navigating the sandbox or fetching a URL.
const invite = document.createElement("div");
invite.innerHTML = `<label>Spin invitation<input data-invite-url type="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste a Spin or Share board link" style="width:100%;min-height:44px;font-size:16px"></label>
<button type="button" data-invite-check>Review invitation</button>`;
note.before(invite);
const address = invite.querySelector("input");
box.addEventListener("toggle", () => {
  if (!box.open) address.value = "";
});
field("cancel").addEventListener(
  "click",
  () => {
    if (pending?.v.mode) address.value = "";
  },
  { capture: true },
);

function appearance(next) {
  const detail = { next };
  undo.dispatchEvent(new CustomEvent("invite-display", { detail }));
  return detail.current;
}
function parseInvitation(value) {
  let raw = value.trim();
  // A Share comparison has no display preference. Its Draw action defaults to a wheel.
  if (raw.startsWith("https://composer.loftwah.com/share?")) {
    raw = window.parseMaestroLink(raw).spinUrl;
    if (!raw) throw Error();
  }
  if (
    raw.length > 160000 ||
    !/^https:\/\/spin\.loftwah\.com\//.test(raw) ||
    /[\s\\]/.test(raw)
  )
    throw Error();
  const url = new URL(raw);
  if (
    url.pathname !== "/" ||
    url.origin !== "https://spin.loftwah.com" ||
    url.username ||
    url.password
  )
    throw Error();
  const opts = url.searchParams,
    hash = new URLSearchParams(url.hash.slice(1));
  const accept = (params, keys) => {
    for (const key of params.keys())
      if (!keys.includes(key) || params.getAll(key).length !== 1) throw Error();
  };
  accept(opts, [
    "preset",
    "rounds",
    "variant",
    "display",
    "theme",
    "play",
    "board",
  ]);
  // Maestro adds this hint to Edit a copy and Remix. We are already
  // in the editor, so still review the complete invitation before applying it.
  accept(hash, ["wheel", "mix", "edit"]);
  if (hash.has("edit") && hash.get("edit") !== "1") throw Error();
  const display = opts.get("display") ?? "wheel",
    play = opts.get("play") ?? "play",
    theme = opts.get("theme") ?? "arcade";
  if (
    !["wheel", "slots"].includes(display) ||
    !["play", "spark", "quick"].includes(play) ||
    (display === "wheel" && play !== "play")
  )
    throw Error();
  const template = hash.has("wheel");
  if (
    template &&
    (hash.has("mix") ||
      opts.has("preset") ||
      opts.has("rounds") ||
      opts.has("variant"))
  )
    throw Error();
  const preset = template ? "custom" : lookupPack(opts.get("preset"))?.id;
  const config = template
    ? validateSpinConfig(JSON.parse(hash.get("wheel")))
    : readPack(url);
  if (
    !preset ||
    !config ||
    ![...bestOf.options].some((o) => o.value === String(config.bestOf))
  )
    throw Error();
  let artwork;
  if (opts.has("board")) {
    const ids = opts.get("board").split(",");
    artwork = window.makeMaestroBoard(ids, display === "slots");
    if (
      artwork.entries.length !== config.entries.length ||
      artwork.entries.some((label, i) => label !== config.entries[i])
    )
      throw Error("board mismatch");
  }
  const mode = { display, play, theme };
  if (!appearance({ check: mode })) throw Error();
  return {
    wheel: {
      preset,
      question: config.question,
      bestOf: String(config.bestOf),
      choices: config.entries.map((label) => ({ label, enabled: true })),
    },
    artwork,
    preferences: null,
    area: null,
    mode,
  };
}
async function inspectInvite() {
  cancel();
  const ticket = generation,
    base = fingerprint(),
    raw = address.value;
  const current = () =>
    generation === ticket && box.open && address.value === raw;
  let resolving = false,
    pictures;
  try {
    const v = parseInvitation(address.value);
    if (v.artwork) {
      resolving = true;
      note.textContent = "Checking the artwork in this archive…";
      const board = await window.withBoardPictures(v.artwork);
      if (!current()) return;
      pictures = await Promise.all(
        board.pieces.map(async (piece) => {
          const image = document.createElement("img");
          image.src =
            board.images?.get(piece.id) ||
            "./board-thumbs/" + piece.id + ".webp";
          image.alt = piece.alt;
          image.style.cssText =
            "display:block;width:112px;max-width:100%;height:auto;margin-block:6px";
          await image.decode();
          return image;
        }),
      );
      if (!current()) return;
      if (fingerprint() !== base) {
        note.textContent = "The wheel changed. Review the invitation again.";
        return;
      }
      v.artwork = { ...board, question: v.wheel.question };
    }
    reviewCopy(v, base);
    if (v.artwork) {
      const rows = review.querySelectorAll("ol li");
      for (const [index, piece] of v.artwork.pieces.entries()) {
        const image = pictures[index];
        const details = document.createElement("small");
        details.textContent =
          piece.title + " · " + piece.credit + " · " + piece.id;
        rows[index].append(image, details);
      }
    }
    review
      .querySelector("p")
      .append(
        " " +
          (v.mode.display === "wheel" ? "Wheel" : "Slots") +
          " · " +
          v.mode.play +
          " · " +
          v.mode.theme,
      );
  } catch (error) {
    if (!current()) return;
    cancel();
    if (resolving && error?.code === "BOARD_PREVIEW_UNAVAILABLE") {
      note.textContent = error.message;
      return;
    }
    note.textContent = resolving
      ? error?.code === "CAPABILITY_DENIED"
        ? "Board preview needs permission to read images from Maestro Share. You can open a saved board file instead."
        : "Could not check the artwork. Open the saved board file or try again."
      : "Check the invitation and the order of its artwork. Use a Spin draft or a Share board with two to four choices. Your draft is unchanged.";
  }
}
invite.querySelector("button").onclick = inspectInvite;
address.oninput = () => {
  cancel();
  note.textContent = "";
};
address.onkeydown = (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    e.stopPropagation();
    inspectInvite();
  }
};
