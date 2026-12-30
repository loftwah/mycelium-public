// Inserted into the pinned Top Nine editor scope by editor.mjs.
const reviewed = [
  {
    kind: "album",
    cover: approvedOpenGoldbergCover,
    title: approvedOpenGoldbergCover.shortTitle,
    href:
      "https://music.apple.com/us/album/bach-goldberg-variations/" +
      approvedOpenGoldbergCover.appleAlbumId,
  },
  {
    kind: "game",
    cover: approvedAnarchCover,
    title: "Anarch",
    href: approvedAnarchCover.entity,
  },
];
const automatic = document.createElement("input");
automatic.type = "checkbox";
automatic.dataset.autoSearch = "";
const consent = document.createElement("label");
consent.className = "experience-note";
consent.append(
  automatic,
  " Search as I type. After a pause, send my search words to Apple or Wikidata. Pictures stay here.",
);
const matches = document.createElement("div");
matches.dataset.localCovers = "";
matches.setAttribute("aria-live", "polite");
music.form.after(consent, matches);
let timer: number | undefined;
let composing = false;
function cancelTimer() {
  window.clearTimeout(timer);
  timer = undefined;
}
function suggest() {
  clearSearch();
  const term = entry(music.query.value, 80).toLowerCase();
  if (composing || !music.panel.open || term.length < 2) return;
  const slot = target;
  for (const pick of reviewed) {
    if (kind !== pick.kind || !pick.title.toLowerCase().includes(term))
      continue;
    if (kind === "game" && music.platform.value !== "all") continue;
    const button = document.createElement("button");
    button.type = "button";
    const image = document.createElement("img");
    image.src = pick.cover.src;
    image.alt = "";
    image.width = image.height = 44;
    image.style.objectFit = "contain";
    button.append(image, " " + pick.title + " · Includes artwork");
    button.addEventListener("click", () => {
      if (target !== slot || !button.isConnected) return;
      clearSearch();
      fillFromPick(pick);
    });
    matches.append(button);
  }
  if (!automatic.checked || /[:/@\\]|www\.|\S+\.\w{2,}/i.test(term)) return;
  const generation = searchRun;
  timer = window.setTimeout(() => {
    if (
      generation === searchRun &&
      automatic.checked &&
      music.panel.open &&
      slot === target &&
      !composing &&
      term === entry(music.query.value, 80).toLowerCase()
    )
      void runSearch();
  }, 550);
}
music.query.addEventListener("compositionstart", () => {
  composing = true;
  clearSearch();
});
music.query.addEventListener("compositionend", () => {
  composing = false;
  suggest();
});
music.query.addEventListener("input", (event) => {
  if (event.isComposing) clearSearch();
  else suggest();
});
automatic.addEventListener("change", suggest);

// The policy event and the rejected fetch can arrive in either order. Only
// replace the connection error for the current search in this document.
const deniedCatalogues = new Set<string>();
let failedLookup: { run: number; host: string; message: string } | undefined;
function explainRefusal() {
  if (
    !failedLookup ||
    failedLookup.run !== searchRun ||
    !deniedCatalogues.has(failedLookup.host) ||
    music.status.textContent !== failedLookup.message
  )
    return;
  const provider =
    failedLookup.host === "www.wikidata.org" ? "Wikidata" : "Apple";
  note(
    "This workspace blocks searches on " +
      provider +
      ". Choose Photos to add your own picture, or enter a title.",
  );
}
document.addEventListener("securitypolicyviolation", (event) => {
  if (
    !event.isTrusted ||
    event.disposition !== "enforce" ||
    event.effectiveDirective !== "connect-src"
  )
    return;
  let address: URL;
  try {
    address = new URL(event.blockedURI);
  } catch {
    return;
  }
  if (
    address.origin !== "https://www.wikidata.org" &&
    address.origin !== "https://itunes.apple.com"
  )
    return;
  deniedCatalogues.add(address.hostname);
  explainRefusal();
});
