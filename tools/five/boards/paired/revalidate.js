// This runs inside preview(), once for each live image (including Compare).
const controller = new AbortController();
reviewChecks.add(controller);
let checkNumber = 0;
let readyToShow = false;
const retry = node(parent, "button", "Check again");
retry.type = "button";
retry.hidden = true;
status.setAttribute("role", "status");
function mask(hide) {
  img.hidden = meta.hidden = hide;
  if (!multiple) save.inert = pick.inert = withdraw.inert = hide;
}
function stopChecking() {
  controller.abort();
  reviewChecks.delete(controller);
  retry.hidden = true;
  if (!multiple) save.inert = pick.inert = withdraw.inert = false;
}
function stillHere(n) {
  return current() && !controller.signal.aborted && n === checkNumber;
}
async function recheck() {
  const turn = ++checkNumber;
  if (!stillHere(turn)) return;
  mask(true);
  retry.hidden = true;
  title.textContent = "Checking artwork…";
  status.textContent = "";
  if (document.hidden || !readyToShow) return;
  try {
    await checked(x);
    if (!stillHere(turn) || document.hidden) return;
    mask(false);
    title.textContent = x.title;
    status.textContent = "Live original · SHA-256 verified";
  } catch (error) {
    if (!stillHere(turn)) return;
    if ([404, 410].includes(error.status)) {
      block("Artwork is no longer available in this library.", error);
      return;
    }
    title.textContent = "Artwork hidden";
    status.textContent =
      "Couldn’t confirm access. Check your connection and try again.";
    retry.hidden = false;
  }
}
document.addEventListener("visibilitychange", recheck, {
  signal: controller.signal,
});
retry.onclick = recheck;
