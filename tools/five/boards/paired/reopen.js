// Run after archive availability and the member's saved view have been read.
window.receiveShareBoard = (params) => {
  if (!Array.isArray(params) || params.length !== 1) return;
  const { key, value } = params[0] ?? {};
  if (
    typeof value !== "string" ||
    value.length > 520 ||
    !["artwork", "board"].includes(key)
  )
    return;
  const notice = (text) => {
    if (panel.open) say(text);
    else output.textContent = text;
  };
  if (
    working ||
    [...document.querySelectorAll("dialog[open]")].some((d) => d !== panel)
  ) {
    const active = [...document.querySelectorAll("dialog[open]")]
      .filter((d) => d !== panel)
      .pop();
    const hint = active?.querySelector("output");
    if (hint && !hint.textContent)
      hint.textContent =
        "Finish this view, then open the selection from Spin again.";
    return;
  }
  const requested = value.split(",");
  let info;
  try {
    if (key === "artwork" ? requested.length !== 1 : requested.length < 2)
      throw Error();
    info = check(requested);
  } catch {
    notice(
      "This selection is unavailable in the installed archive. Check the public link in Spin.",
    );
    return;
  }
  if (key === "artwork") {
    open(items.get(requested[0]));
    return;
  }
  if (!panel.open) launcher.click();
  if (ids.join(",") === value) {
    say("The board matches the order in Spin.");
    panel.scrollTop = 0;
    return;
  }
  if (!ids.length && !past.length && !get("link").value) {
    change(
      requested,
      "Opened the board from Spin. Your shortlist stays the same.",
    );
    panel.scrollTop = 0;
    return;
  }
  if (get("link").value && get("link").value !== info.url) {
    say(
      "Finish reviewing your link before opening another board from Spin.",
      "link",
    );
    return;
  }
  // Use the same review and undo path as a pasted canonical board link.
  get("link").value = info.url;
  get("review").click();
};
window.dispatchEvent(new Event("share-board-ready"));
