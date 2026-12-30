// Only the published reader receives this build-time address. Never derive a
// destination from a profile field, referrer, visitor query or another app.
export function profileShare(
  parent,
  desktop,
  { handle, title, intro },
  copyAddress,
) {
  const name = handle.toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{0,39}$/.test(name)) return;
  const target = new URL(desktop);
  target.searchParams.set("profile", name);
  const url = target.href;
  const box = document.createElement("div");
  box.className = "profile-share";
  box.innerHTML = `<button type="button" data-share-profile hidden>Share profile</button>
   <button type="button" data-copy-profile>Copy profile link</button>
   <p role="status" aria-live="polite" data-share-status></p>
   <label data-share-fallback hidden>Published profile URL<input readonly></label>`;
  const [share, copy, status, fallback] = box.children;
  const input = fallback.querySelector("input");
  input.value = url;
  function manual(message) {
    fallback.hidden = false;
    status.textContent = message;
    if (box.isConnected) {
      input.focus();
      input.select();
    }
  }
  function busy(value) {
    copy.disabled = share.disabled = value;
  }
  copy.onclick = async () => {
    busy(true);
    try {
      await copyAddress(url);
      status.textContent = "Link copied.";
      fallback.hidden = true;
    } catch {
      manual("Copy the selected page URL using your browser.");
    } finally {
      busy(false);
    }
  };
  if (typeof navigator.share === "function") {
    share.hidden = false;
    share.onclick = async () => {
      busy(true);
      try {
        await navigator.share({ title, text: intro || "", url });
        status.textContent = "";
        fallback.hidden = true;
      } catch (error) {
        if (error?.name !== "AbortError")
          manual("Sharing is unavailable here. Copy the page link below.");
      } finally {
        busy(false);
      }
    };
  }
  parent.append(box);
}
