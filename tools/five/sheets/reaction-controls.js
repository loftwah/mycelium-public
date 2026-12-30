const votes = new Map();
css.textContent +=
  ".proof .gallery-feedback textarea{width:100%;max-width:100%;font:inherit;padding:10px}.proof .gallery-feedback label{display:inline-flex;min-height:44px;align-items:center;gap:6px;margin-right:12px}.proof .gallery-feedback fieldset{min-width:0;margin:10px 0;border:1px solid #73757b;padding:10px}.proof .gallery-feedback input{appearance:auto;width:18px;height:18px}";
css.textContent +=
  ".share-quick-reaction [hidden]{display:none!important} .share-quick-reaction [aria-disabled=true]{opacity:.65}";
let voteVersion = null,
  voteBusy = false;
const likedOption = new Option("Liked artwork", "liked");
scope.add(likedOption);
let relatedId = "";
const relatedOption = new Option("Find similar", "related");
relatedOption.disabled = true;
scope.add(relatedOption);
const similarSort = new Option("Most similar", "similar");
form.elements.sort.add(similarSort);
function setRelated(params) {
  const related = scope.value === "related" && !shelf;
  if (related) {
    params.set("related", relatedId);
    // FormData omits a disabled option on the first render. An empty sort
    // alongside the cursor would select Maestro's legacy ID ordering.
    if (form.elements.sort.value === "similar") params.set("sort", "similar");
  } else if (form.elements.sort.value === "similar") {
    form.elements.sort.value = "newest";
    params.set("sort", "newest");
  }
  similarSort.disabled = !related;
  similarSort.hidden = !related;
}
const likedButton = node(
  nav.querySelector(".station"),
  "button",
  "Liked artwork",
);
likedButton.id = "liked-artwork";
likedButton.type = "button";
const voteStatus = node(nav, "output");
voteStatus.setAttribute("role", "status");
const galleryTitle = document.getElementById("artwork-heading");
const titleNodes = galleryTitle ? [...galleryTitle.childNodes] : [];
const reactionIcons = [
  ...example.querySelectorAll(".share-quick-reaction svg"),
];
function voteControls() {
  const active = scope.value === "liked" && !shelf;
  likedButton.setAttribute("aria-pressed", String(active));
  likedOption.disabled = likedButton.disabled = voteVersion === null;
  if (galleryTitle) {
    if (active) galleryTitle.textContent = "Liked artwork";
    else if (scope.value === "related" && !shelf)
      galleryTitle.textContent = "Similar to " + items.get(relatedId).title;
    else galleryTitle.replaceChildren(...titleNodes);
  }
  for (const b of grid.querySelectorAll("[data-reaction]"))
    b.setAttribute("aria-disabled", String(voteBusy || voteVersion === null));
}
likedButton.onclick = () => {
  const active = scope.value === "liked" && !shelf;
  form.reset();
  q.value = "";
  shelf = false;
  scope.value = active ? "thumb" : "liked";
  if (!active) form.elements.sort.value = "newest";
  reset();
};
async function loadVotes() {
  voteBusy = true;
  voteControls();
  const fresh = new Map();
  try {
    let input = {},
      v;
    do {
      const result = await window.callShare("readReactions", input);
      if (
        result.status !== 200 ||
        !Array.isArray(result.items) ||
        !Number.isSafeInteger(result.version) ||
        (v !== undefined && v !== result.version)
      )
        throw Error();
      v = result.version;
      for (const item of result.items) {
        if (
          items.get(item.id)?.revision !== item.revision ||
          fresh.has(item.id)
        )
          throw Error();
        fresh.set(item.id, item);
      }
      if (!result.after) break;
      if (result.after <= (input.after || "")) throw Error();
      input = { after: result.after, version: v };
    } while (true);
    votes.clear();
    for (const [id, item] of fresh) votes.set(id, item);
    voteVersion = v;
  } catch {
    voteVersion = null;
    voteStatus.textContent =
      "Could not load your private reactions. Reopen Share to try again.";
  } finally {
    voteBusy = false;
    voteControls();
    if (scope.value === "liked" && !shelf) reset();
    else
      for (const b of grid.querySelectorAll("[data-reaction]"))
        paintReaction(b);
  }
}
function paintReaction(b) {
  const active = !!votes.get(b.dataset.asset)?.[b.dataset.reaction];
  b.setAttribute("aria-pressed", String(active));
  if (b.dataset.reaction === "liked") {
    b.querySelector("span").textContent = active ? "Liked" : "Like";
    b.parentElement.querySelector("[data-like-similar]").hidden = !active;
  }
}
async function changeVote(button, x, key) {
  if (voteBusy || voteVersion === null) return;
  const id = x.assetId;
  const old = votes.get(id);
  const next = {
    id,
    revision: x.revision,
    liked: !!old?.liked,
    less: !!old?.less,
  };
  next[key] = !next[key];
  voteBusy = true;
  voteControls();
  voteStatus.textContent = "Saving…";
  try {
    const result = await window.callShare("saveReaction", {
      ...next,
      version: voteVersion,
    });
    if (result.status !== 200 || result.version !== voteVersion + 1)
      throw Error();
    voteVersion = result.version;
    if (next.liked || next.less) votes.set(id, next);
    else votes.delete(id);
    voteStatus.textContent =
      key === "liked"
        ? next.liked
          ? "Saved to Liked artwork."
          : "Removed from Liked artwork."
        : next.less
          ? "Saved your preference."
          : "Preference removed.";
    if (scope.value === "liked" && !shelf && !next.liked) {
      reset();
      likedButton.focus();
    } else
      for (const b of grid.querySelectorAll("[data-reaction]"))
        paintReaction(b);
  } catch {
    await loadVotes();
    if (voteVersion !== null)
      voteStatus.textContent =
        "Review the latest reactions. Your change could not be confirmed.";
  } finally {
    voteBusy = false;
    voteControls();
  }
}
function reactionRow(tile, x) {
  if (x.live || x.hiddenFromGallery || x.assetId.startsWith("live-")) return;
  const group = node(tile, "div");
  group.className = "share-quick-reaction";
  const similar = node(group, "button", "Find similar");
  similar.type = "button";
  similar.dataset.likeSimilar = "";
  similar.setAttribute("aria-label", "Find artwork similar to " + x.title);
  similar.onclick = () => {
    relatedId = x.assetId;
    relatedOption.disabled = false;
    relatedOption.textContent = "Similar to " + x.title;
    form.reset();
    q.value = "";
    shelf = false;
    scope.value = "related";
    form.elements.sort.value = "similar";
    reset();
    scope.focus();
  };
  const feedback = node(group, "button", "Feedback");
  feedback.type = "button";
  feedback.dataset.artworkFeedback = "";
  feedback.setAttribute("aria-label", "Give feedback on " + x.title);
  feedback.onclick = () => open(x, true);
  for (const [i, key] of ["liked", "less"].entries()) {
    const button = node(group, "button");
    button.type = "button";
    button.dataset.reaction = key;
    button.dataset.asset = x.assetId;
    button.setAttribute(i ? "data-share-less" : "data-share-quick-like", "");
    button.setAttribute(
      "aria-label",
      (i ? "Show less work like " : "Like ") + x.title,
    );
    if (reactionIcons[i]) button.append(reactionIcons[i].cloneNode(true));
    node(button, "span", i ? "Not for me" : "Like");
    group.insertBefore(button, similar);
    button.onclick = () => changeVote(button, x, key);
    paintReaction(button);
  }
}

// Keep recovery actions outside the tile list so empty pages cannot be saved
// as a sheet containing the message instead of artwork.
const emptyGallery = document.createElement("div");
emptyGallery.className = "gallery-empty";
emptyGallery.hidden = true;
grid.before(emptyGallery);
css.textContent +=
  ".gallery-empty[hidden]{display:none!important}.gallery-empty button{font:inherit;min-height:44px;padding:8px 14px;border:1px solid currentColor;color:inherit;background:transparent;border-radius:6px;margin:4px;cursor:pointer}.gallery-empty button:focus-visible{outline:3px solid currentColor;outline-offset:2px}";
function renderEmpty(page, filters) {
  renderFacets(page, filters);
  emptyGallery.replaceChildren();
  emptyGallery.hidden = Boolean(page.total || shelf || scope.value === "live");
  if (emptyGallery.hidden) return;
  const filtered = Boolean(
    q.value.trim() ||
    filters.project ||
    filters.category ||
    filters.tag ||
    filters.orientation !== "any",
  );
  const similar = Boolean(filters.related);
  const subjectOnly =
    similar && page.relatedTitle && !filtered && !filters.liked;
  const heading =
    similar && !page.relatedTitle
      ? "This artwork is unavailable"
      : subjectOnly
        ? "No artwork shares these tags yet"
        : filtered || similar
          ? "No artwork matches these filters"
          : filters.liked
            ? "No liked artwork yet"
            : "No artwork available";
  node(emptyGallery, "h2", heading);
  const action = (label, liked = false, project = "") => {
    const b = node(emptyGallery, "button", label);
    b.type = "button";
    b.onclick = () => {
      form.reset();
      q.value = "";
      scope.value = liked ? "liked" : "all";
      shelf = false;
      form.elements.sort.value = liked ? "newest" : "featured";
      form.elements.project.value = project;
      reset();
      q.focus();
    };
  };
  if (subjectOnly && page.relatedProject)
    action(
      "Browse " + artworkLabel(page.relatedProject) + " artwork",
      false,
      page.relatedProject,
    );
  if (filters.liked && !filtered)
    node(
      emptyGallery,
      "p",
      "Give a piece a thumbs-up using Feedback, then find it here.",
    );
  if (filters.liked && filtered) action("Clear filters", true);
  else action("Browse all artwork");
}

const resultControls = readout.parentElement;
readout.setAttribute("role", "status");
css.textContent +=
  ".gallery-results button{font:inherit;min-height:44px;max-width:100%;overflow-wrap:anywhere;cursor:pointer;color:inherit;border:1px solid currentColor;background:transparent;border-radius:18px;padding:5px 10px}.gallery-results button:focus-visible{outline:3px solid currentColor;outline-offset:3px}";
function renderFacets(page, filters) {
  for (const old of resultControls.querySelectorAll("[data-result-control]"))
    old.remove();
  const facets = [];
  if (filters.related)
    facets.push([
      "related",
      page.relatedTitle ? "Similar to " + page.relatedTitle : "Similar artwork",
    ]);
  if (q.value.trim()) facets.push(["art", q.value.trim()]);
  for (const name of ["project", "category", "orientation", "tag"]) {
    if (!filters[name] || (name === "orientation" && filters[name] === "any"))
      continue;
    facets.push([
      name,
      form.elements[name].selectedOptions[0]?.textContent ||
        artworkLabel(filters[name]),
    ]);
  }
  const add = (label, fn) => {
    const b = node(resultControls, "button", label);
    b.type = "button";
    b.dataset.resultControl = "";
    b.onclick = fn;
    return b;
  };
  const remove = (keys) => {
    for (const key of keys) {
      if (key === "related") {
        scope.value = "all";
        if (form.elements.sort.value === "similar")
          form.elements.sort.value = "featured";
      } else form.elements[key].value = key === "orientation" ? "any" : "";
    }
    reset();
    q.focus();
  };
  for (const [key, label] of facets) {
    const b = add(label + " ×", () => remove([key]));
    b.className = "gallery-active-filter";
    b.setAttribute("aria-label", "Remove filter: " + label);
  }
  if (facets.length > 1)
    add("Clear filters", () => remove(facets.map(([key]) => key)));
  const subject =
    filters.related && page.relatedTitle && items.get(filters.related);
  if (subject) add("Back to original artwork", () => open(subject));
  if (shelf || scope.value === "live") return;
  const summary =
    page.total.toLocaleString("en-AU") +
    (page.total === 1 ? " piece" : " pieces") +
    (facets.length ? " found" : "") +
    (filters.sort === "similar"
      ? " · Most similar"
      : filters.sort === "featured" && !facets.length
        ? " · Project mix"
        : "");
  readout.textContent = summary;
  if (page.total > page.items.length) {
    const range = node(
      resultControls,
      "span",
      page.start +
        1 +
        "–" +
        (page.start + page.items.length) +
        " of " +
        page.total,
    );
    range.dataset.resultControl = "";
    readout.append(" · ", range);
  }
}
