// Keep public Maestro destinations available even when the desktop routes internally.
function returnButton(parent, key, value, label) {
  const button = node(parent, "button", label);
  button.dataset.shareReturn = key;
  button.hidden = !window.shareRouteAvailable;
  button.onclick = async () => {
    if (button.disabled || !button.isConnected) return;
    button.disabled = true;
    try {
      await window.returnToShare(key, value);
    } catch {
      if (button.isConnected)
        status.textContent =
          "Share could not open here. Use the public artwork link instead.";
    } finally {
      button.disabled = false;
    }
  };
}
window.addEventListener("share-route-ready", () => {
  for (const button of document.querySelectorAll("[data-share-return]"))
    button.hidden = false;
});
