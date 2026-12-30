function mountPalette(piece, x, canonical, signal, load) {
  const button = node(
    piece.querySelector(".piece-actions"),
    "button",
    "Pick colours",
  );
  button.type = "button";
  button.dataset.colours = "";
  const path = canonical + "/palette";
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-label", "Colour study");
  dialog.className = "artwork-study";
  const host = node(dialog, "div");
  const root = host.attachShadow({ mode: "open" });
  let objectUrl;
  let selection = "";
  function release() {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
    root.replaceChildren();
  }
  signal.addEventListener(
    "abort",
    () => {
      release();
      dialog.remove();
    },
    { once: true },
  );
  dialog.addEventListener("close", () => {
    release();
    if (!signal.aborted) button.focus();
  });
  async function render() {
    release();
    root.innerHTML = studyHTML;
    root.querySelector(".back").onclick = () => dialog.close();
    const desk = root.querySelector("[data-palette]");
    const status = desk.querySelector("[data-status]");
    const poster = desk.querySelector("[data-poster]");
    poster.alt = x.alt;
    desk
      .querySelector("[data-picker]")
      .setAttribute("aria-label", "Pick a colour from " + x.title);
    desk.querySelector("figcaption strong").textContent = x.title;
    desk.querySelector("figcaption span").textContent = x.credit;
    const restore = root.querySelector("[data-restore]");
    restore.querySelector("button").onclick = () => {
      try {
        const url = new URL(restore.querySelector("input").value);
        if (
          url.origin + url.pathname !== path ||
          url.username ||
          url.password ||
          !new URLSearchParams(url.hash.slice(1)).has("points")
        )
          throw Error();
        selection = url.hash;
        render();
      } catch {
        restore.querySelector("p").textContent =
          "Choose a palette link for this artwork.";
      }
    };
    try {
      const res = await load({
        signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      });
      const blob = await res.blob();
      if (!dialog.open || !desk.isConnected) return;
      objectUrl = URL.createObjectURL(blob);
      poster.src = objectUrl;
      Object.assign(desk.dataset, {
        preview: objectUrl,
        revision: x.revision,
        id: x.assetId,
        title: x.title,
        source: canonical,
      });
      await document.fonts.load("600 72px Space");
      if (desk.isConnected)
        await startColourStudy(desk, new URL(path + selection));
    } catch {
      status.textContent =
        "The colour picker could not load this preview. Close it and try again.";
    }
  }
  button.onclick = () => {
    document.body.append(dialog);
    dialog.showModal();
    render();
  };
}
