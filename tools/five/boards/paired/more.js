// Preserve the original public gallery's loading control. An explicit Next
// still opens a discrete page, and a saved v1 view records the latest batch.
const pages = document.querySelector(".gallery-pages");
const more = pages.querySelector("[data-artwork-next]");
const moreStatus = pages.querySelector("[data-artwork-status]");
grid.after(pages);
more.href = "#gallery-tools";
let expanded = 0,
  lastStart = 0,
  nextCursor = "";
const observer =
  typeof IntersectionObserver === "function"
    ? new IntersectionObserver(
        ([entry]) => {
          if (
            entry?.isIntersecting &&
            !nav.contains(document.activeElement) &&
            !dlg.open &&
            !document.querySelector("dialog[open]")
          )
            extendGallery(false);
        },
        { rootMargin: "0px 0px 420px" },
      )
    : null;
function extendGallery(explicit) {
  if (!nextCursor || busy || timer || more.hidden) return;
  const before = grid.childElementCount;
  stack.push(after);
  after = nextCursor;
  expanded++;
  render(true);
  const added = grid.childElementCount - before;
  if (explicit && added > 0)
    focusAtStart(grid.children[before].querySelector("[data-artwork-open]"));
  moreStatus.textContent = more.hidden
    ? "You’ve reached the end."
    : added + " more pieces loaded.";
}
more.onclick = (e) => {
  e.preventDefault();
  extendGallery(true);
};
function syncPages(page) {
  observer?.disconnect();
  nextCursor = page.nextAfter || "";
  more.hidden = !nextCursor || shelf || scope.value === "live";
  moreStatus.textContent = "";
  if (!more.hidden) observer?.observe(more);
  const hint = nav.querySelector("#view-page-hint");
  hint.hidden = !expanded;
  hint.textContent = expanded
    ? "Keep view saves the most recently loaded page (" +
      (lastStart + 1) +
      "–" +
      grid.childElementCount +
      ")."
    : "";
}
const viewHint = node(nav, "p");
viewHint.id = "view-page-hint";
viewHint.hidden = true;
