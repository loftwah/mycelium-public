// A live shortlist stays separate from the public board and its deep links.
function privateSheet({ nav, selected, library, items, catalogue, archive }) {
  const open = document.createElement("button");
  open.id = "private-sheet";
  open.type = "button";
  open.textContent = "Private contact sheet";
  open.setAttribute("aria-haspopup", "dialog");
  nav.querySelector(".station").append(open);
  function update() {
    open.hidden = ![...selected].some((id) => library()?.isLive(id));
  }
  nav.addEventListener("shortlist-render", update);
  update();
  const panel = document.createElement("dialog");
  panel.id = "private-export";
  panel.setAttribute("aria-labelledby", "private-heading");
  panel.innerHTML = `<style>
   #private-export{box-sizing:border-box;margin:auto;padding:clamp(16px,4vw,28px);border:1px solid #565b64;border-radius:14px;width:min(94vw,560px);max-height:90dvh;overflow:auto;color:#f5f7f8;background:#202327;font:500 15px/1.45 system-ui;overflow-wrap:anywhere;color-scheme:dark}
   #private-export::backdrop{background:#10131bd9}
   #private-export small{font:700 12px ui-monospace,monospace;letter-spacing:1.4px;color:#c5ff47}
   #private-export h2{margin:8px 0;font:700 25px/1.15 system-ui;color:white}
   #private-export ol{padding:0;list-style:none;display:grid;gap:7px;counter-reset:sheet}
   #private-export li{background:#101318;border-radius:8px;padding:12px;counter-increment:sheet;border-left:4px solid #ff8841}
   #private-export li::before{content:counter(sheet,decimal-leading-zero) '  /  ';font:700 13px ui-monospace,monospace;color:#ff9b5f}
   #private-export span{display:block;color:#d5d9de;margin-top:4px}
   #private-export button{min-height:44px;border:none;border-radius:7px;padding:8px 13px;color:#181a1c;background:#eef1f4;font:700 14px system-ui;cursor:pointer}
   #private-export button:focus-visible{outline:3px solid #92dcff;outline-offset:3px}
   #private-export button:disabled{opacity:.6;cursor:default}
   #private-export div{display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between}
   #private-export #private-download{background:#c5ff47}
   #private-export output{display:block;margin:14px 0;min-height:1.5em;color:#c5ff47}
   #private-export [hidden]{display:none!important}
  </style>
  <small>SHARE / PRIVATE</small><h2 id="private-heading">Contact sheet</h2>
  <p>Check the credits and permitted uses. The ZIP includes a JPEG, credits and source records. Withdrawal cannot recall downloaded copies.</p>
  <ol></ol><output role="status" id="private-status"></output>
  <div><button type="button" id="private-close">Close</button><button type="button" id="private-download">Download ZIP</button></div>`;
  document.body.append(panel);
  const list = panel.querySelector("ol"),
    status = panel.querySelector("output");
  const close = panel.querySelector("#private-close"),
    save = panel.querySelector("#private-download");
  let picks = [],
    job = null,
    saving = false;
  function current() {
    if (selected.size !== picks.length || !picks.length || picks.length > 4)
      return false;
    return [...selected].every((id, i) => {
      const x = items.get(id),
        p = picks[i];
      return (
        x &&
        x.assetId === p.assetId &&
        x.record === p.record &&
        x.revision === p.revision
      );
    });
  }
  function text(row, tag, value) {
    const el = document.createElement(tag);
    el.textContent = value;
    row.append(el);
  }
  open.onclick = () => {
    if (job || panel.open) return;
    list.replaceChildren();
    picks = [...selected].map((id) => items.get(id));
    const usable =
      picks.length > 0 && picks.length <= 4 && picks.some((x) => x?.live);
    const missing =
      usable && picks.find((x) => !x?.live && !archive(x?.assetId));
    save.disabled = !usable || !!missing || !current();
    if (usable)
      for (const x of picks) {
        if (!x) continue;
        const row = document.createElement("li");
        text(row, "strong", x.title);
        text(row, "span", x.credit);
        text(
          row,
          "span",
          x.live
            ? "Live · " + x.rights
            : "Archive · Check current permissions in Maestro.",
        );
        list.append(row);
      }
    status.textContent = !usable
      ? "Shortlist one to four picks, including a live artwork."
      : missing
        ? "Preview unavailable for " +
          missing.title +
          ". Remove it to continue."
        : "Live files will be checked again before download.";
    panel.showModal();
    panel.scrollTop = 0;
    close.focus({ preventScroll: true });
  };
  function dismiss() {
    if (saving) return;
    if (job) job.abort();
    else panel.close();
  }
  panel.oncancel = (e) => {
    e.preventDefault();
    dismiss();
  };
  close.onclick = dismiss;
  panel.onclose = () => {
    list.replaceChildren();
    picks = [];
    open.focus();
  };
  save.onclick = async () => {
    if (job || save.disabled || !panel.open) return;
    job = new AbortController();
    const { signal } = job;
    const progress = (message) => {
      if (!signal.aborted) status.textContent = message;
    };
    close.textContent = "Cancel export";
    save.disabled = true;
    close.focus();
    try {
      if (!current()) throw Error();
      const lib = library(),
        livePicks = picks.filter((x) => x.live);
      const board = {
        pieces: picks.map((x) => ({ ...x, id: x.assetId })),
        file: { catalogue },
        url: null,
      };
      const byId = new Map(picks.map((x) => [x.assetId, x]));
      const blob = await render(
        board,
        (id) => byId.get(id),
        signal,
        progress,
        lib,
      );
      signal.throwIfAborted();
      progress("Checking live availability…");
      await lib.confirmSheet(livePicks);
      signal.throwIfAborted();
      if (!panel.open || !current()) throw Error();
      saving = true;
      close.disabled = true;
      progress("Saving the private copy…");
      await window.saveToHost("private-contact-sheet.zip", blob);
      progress("Check Downloads for private-contact-sheet.zip.");
    } catch {
      status.textContent = signal.aborted
        ? "Export cancelled."
        : saving
          ? "Save not confirmed. Check Downloads before trying again."
          : "Could not verify every pick. Close and refresh the library before trying again.";
    } finally {
      saving = false;
      job = null;
      close.disabled = false;
      close.textContent = "Close";
      save.disabled = !current();
      close.focus();
    }
  };
}
