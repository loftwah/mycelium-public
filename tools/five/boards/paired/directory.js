// The original directory uses root-relative routes. In an installed frame
// the root is Oyster. Keep the anchor destinations useful for opening on the web.
const directory = root.querySelector(".spin-directory");
const choicesIndex = document.createElement("details");
choicesIndex.className = "spin-directory";
choicesIndex.dataset.presetIndex = "";
choicesIndex.hidden = true;
directory.after(choicesIndex);
function indexPack(pack) {
  const summary = document.createElement("summary");
  summary.textContent = pack.label + " · " + pack.entries.length + " choices";
  const list = document.createElement("ul");
  for (const entry of pack.entries) {
    const li = document.createElement("li");
    li.textContent = entry;
    list.append(li);
  }
  for (const key of directory
    .getAttributeNames()
    .filter((name) => name.startsWith("data-astro-cid-"))) {
    for (const el of [choicesIndex, summary, list, ...list.children])
      el.setAttribute(key, "");
  }
  choicesIndex.replaceChildren(summary, list);
  choicesIndex.dataset.presetIndex = pack.id;
  choicesIndex.open = false;
  choicesIndex.hidden = false;
}
for (const link of root.querySelectorAll(
  ".spin-directory a, a[data-example-link]",
)) {
  const destination = new URL(
    link.getAttribute("href"),
    "https://spin.loftwah.com/",
  );
  if (
    destination.origin !== "https://spin.loftwah.com" ||
    destination.pathname !== "/"
  )
    continue;
  link.href = destination.href;
  const params = destination.searchParams;
  const demo = params.get("example");
  const triple =
    params.get("display") === "slots" && params.get("play") === "spark";
  const pack = lookupPack(triple ? spinDefaultPreset : params.get("preset"));
  link.addEventListener("click", async (event) => {
    stop(event);
    if (playing || transferring || gesture || setup.inert) return;
    if (session?.status === "open") {
      showError("Finish or abandon this series before changing wheels.");
      get("home-stage").scrollIntoView({ block: "start" });
      return;
    }
    if (demo) {
      const before = session;
      try {
        const record = await readSpinExample(demo);
        if (!record || session !== before || gesture || !reset()) return;
        detachBoard();
        memberId = owner = "";
        example = demo;
        root.dataset.spinExample = demo;
        choicesIndex.hidden = true;
        render(record);
        get("home-stage").scrollIntoView({ block: "start" });
      } catch {
        showError("Could not open this example. Try another draw.");
      }
      return;
    }
    if (!pack || !reset()) return;
    delete root.dataset.spinExample;
    detachBoard();
    const config = {
      question: pack.question,
      entries: pack.entries,
      bestOf: 1,
      preset: pack.id,
    };
    get("browse-wheels").dispatchEvent(
      new CustomEvent("wheelmix", { detail: config }),
    );
    get("undo-wheel").dispatchEvent(
      new CustomEvent("invite-display", {
        detail: {
          next: {
            display: triple ? "slots" : "wheel",
            play: triple ? "spark" : "play",
            theme,
          },
        },
      }),
    );
    if (triple) choicesIndex.hidden = true;
    else indexPack(pack);
    get("home-stage").scrollIntoView({ block: "start" });
  });
}
