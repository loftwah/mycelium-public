// Bind only the release's own examples. A user's PDF never enters this map.
function guideFile(path) {
  const bytes = paperworkExamples[path];
  if (!bytes) throw Error("Example unavailable.");
  return Uint8Array.from(atob(bytes), (ch) => ch.charCodeAt(0));
}
function mountPaperworkGuide() {
  const pictured = document.getElementById("pictured-sample");
  pictured.href = "#sample";
  pictured.onclick = (event) => {
    event.preventDefault();
    document.getElementById("sample").click();
  };
  const dialog = document.createElement("dialog");
  dialog.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (
      (event.metaKey || event.ctrlKey) &&
      ["s", "p"].includes(event.key.toLowerCase())
    )
      event.preventDefault();
  });
  dialog.id = "paperwork-guide";
  dialog.setAttribute("aria-label", "Paperwork help and privacy");
  dialog.style.cssText =
    "padding:0;border:none;width:min(98vw,850px);max-width:100%;max-height:94dvh;overflow:auto;background:#18191c;color:white";
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "Back to Paperwork";
  close.style.cssText =
    "position:sticky;top:0;z-index:2;background:#fc5b05;color:#161719;border:0;padding:12px 20px;min-height:44px;font-weight:bold";
  close.onclick = () => dialog.close();
  const container = document.createElement("div");
  const shadow = container.attachShadow({ mode: "open" });
  const template = document.createElement("template");
  template.innerHTML = paperworkGuide.html;
  const content = template.content;
  const style = document.createElement("style");
  style.textContent =
    paperworkGuide.css +
    ":host{display:block;padding:1px 0} *,*::before,*::after{box-sizing:border-box} #garden{scroll-margin-top:55px} img,video{max-width:100%}";
  for (const media of content.querySelectorAll("[src],[poster]")) {
    for (const attr of ["src", "poster"]) {
      const value = media.getAttribute(attr);
      if (value?.startsWith("/")) media.setAttribute(attr, "." + value);
    }
  }
  const message = document.createElement("p");
  message.setAttribute("role", "status");
  for (const link of content.querySelectorAll("a")) {
    const target = link.getAttribute("href");
    if (target.startsWith("https://")) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      continue;
    }
    link.href = "#";
    link.onclick = async (event) => {
      event.preventDefault();
      if (target === "/") {
        dialog.close();
        return;
      }
      if (target.startsWith("/?sample=")) {
        const kind = new URLSearchParams(target.slice(2)).get("sample");
        if (!Object.hasOwn(HB, kind)) return;
        dialog.close();
        BB(() => void WB(kind));
        return;
      }
      if (target.startsWith("/examples/")) {
        link.after(message);
        message.textContent = "Preparing download…";
        try {
          const name = target.split("/").pop();
          await deliverPaperwork(
            name,
            guideFile("." + target),
            name.endsWith(".png") ? "image/png" : "application/pdf",
          );
          message.textContent = "Download started.";
        } catch (error) {
          message.textContent = error.message;
        }
      }
    };
  }
  shadow.append(style, content);
  dialog.append(close, container);
  // The frame permits a release asset read and a local media blob.
  // Fetch only when the guide reaches the film. Keep only the packaged movie in memory between opens.
  const video = shadow.querySelector("video");
  const source = video.querySelector("source");
  const path = source.getAttribute("src");
  source.remove();
  const filmStatus = document.createElement("p");
  filmStatus.setAttribute("role", "status");
  video.after(filmStatus);
  let objectUrl, request, guideMovie;
  const loadFilm = async () => {
    if (!dialog.open || request || objectUrl) return;
    const controller = new AbortController();
    request = controller;
    filmStatus.textContent = "Loading the guide video…";
    try {
      if (!guideMovie) {
        const response = await fetch(path, {
          signal: controller.signal,
          redirect: "error",
        });
        if (!response.ok) throw Error();
        const blob = await response.blob();
        if (blob.type !== "video/mp4" || blob.size !== 8706648) throw Error();
        if (!dialog.open || controller.signal.aborted) return;
        guideMovie = blob;
      }
      objectUrl = URL.createObjectURL(guideMovie);
      video.src = objectUrl;
      video.load();
      filmStatus.textContent = "";
    } catch {
      if (!controller.signal.aborted) {
        filmStatus.textContent = "Could not load the video. ";
        const retry = document.createElement("button");
        retry.textContent = "Try again";
        retry.onclick = loadFilm;
        filmStatus.append(retry);
      }
    } finally {
      if (request === controller) request = null;
    }
  };
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) void loadFilm();
    },
    { root: dialog, rootMargin: "300px" },
  );
  observer.observe(video);
  function releaseFilm() {
    request?.abort();
    request = null;
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }
  dialog.addEventListener("close", () => {
    if (!dialog.open) releaseFilm();
  });
  dialog.addEventListener("cancel", releaseFilm);
  window.addEventListener("pagehide", () => {
    releaseFilm();
    guideMovie = null;
  });

  document.body.append(dialog);
  for (const link of document.querySelectorAll(
    'a[href="/help"],a[href="/help#garden"]',
  )) {
    const garden = link.getAttribute("href").endsWith("#garden");
    link.removeAttribute("target");
    link.setAttribute("aria-haspopup", "dialog");
    link.href = "#paperwork-guide";
    link.onclick = (event) => {
      event.preventDefault();
      const popover = link.closest("[popover]");
      if (popover?.matches(":popover-open")) popover.hidePopover();
      message.remove();
      dialog.showModal();
      dialog.scrollTop = 0;
      if (garden)
        shadow.querySelector("#garden").scrollIntoView({ block: "start" });
    };
  }
  const home = document.querySelector('a.wordmark[href="/"]');
  if (home) {
    home.href = location.pathname;
    home.onclick = (e) => {
      e.preventDefault();
      if (!navigator.onLine) {
        document.getElementById("status").textContent =
          "Reconnect before reopening Paperwork. Your document is still here.";
        return;
      }
      BB(() => location.reload());
    };
  }
}
