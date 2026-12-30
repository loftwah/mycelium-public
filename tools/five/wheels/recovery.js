// Offer one recovery draft without opting other windows in.
const autosave = document.createElement("details");
autosave.className = "wheel-recovery";
autosave.innerHTML = `<summary>Draft recovery <span data-auto-light></span></summary>
<p class="note">Start autosave to keep one draft in your Oyster account from this window. The question, rounds and all choices go with it, including disabled ones. Your area and preferences stay out. Wait for Saved before leaving.</p>
<p class="note" data-auto-title style="overflow-wrap:anywhere"></p>
<div style="display:flex;flex-wrap:wrap;gap:10px;margin-block:12px">
<button type="button" data-auto-start>Start autosave</button>
<button type="button" data-auto-stop hidden>Stop autosave</button>
<button type="button" data-auto-preview>Preview draft</button>
<button type="button" data-auto-refresh>Check for changes</button>
<button type="button" data-auto-clear>Clear recovery</button></div>
<div data-auto-confirm hidden><p class="note" data-auto-prompt></p><button type="button" data-auto-yes>Confirm</button> <button type="button" data-auto-no>Cancel</button></div>
<p role="status" class="note" data-auto-status></p>`;
if (mark) autosave.querySelector("summary").prepend(mark.cloneNode(true));
for (const key of container
  .getAttributeNames()
  .filter((k) => k.startsWith("data-astro-cid-")))
  for (const item of [autosave, ...autosave.querySelectorAll("summary,p")])
    item.setAttribute(key, "");
copies.after(autosave);
{
  const ui = (k) => find("auto-" + k);
  let current = null,
    known = false,
    active = false,
    sending = false,
    timer,
    confirmAction,
    epoch = 0;
  const payload = () =>
    JSON.stringify({
      format: version,
      wheel: draftCopy(),
      preferences: null,
      area: null,
    });
  const status = (text, badge = "") => {
    ui("status").textContent = text;
    ui("light").textContent = badge ? " · " + badge : "";
  };
  function paint() {
    ui("start").hidden = !known || active;
    ui("stop").hidden = !active;
    ui("start").disabled = sending;
    ui("preview").hidden = ui("clear").hidden = !current || active || !known;
    ui("refresh").hidden = active;
    for (const name of ["refresh", "preview", "clear"])
      ui(name).disabled = sending;
    ui("title").textContent =
      current && known
        ? "Recovery draft · " +
          (current.data.wheel.question || "Untitled draft")
        : "";
  }
  function dismissRecovery() {
    confirmAction = undefined;
    ui("confirm").hidden = true;
  }
  function halt(text, badge) {
    active = false;
    epoch++;
    clearTimeout(timer);
    dismissRecovery();
    status(text, badge);
    paint();
  }
  function unavailable(conflict) {
    current = null;
    known = false;
    halt(
      conflict
        ? "The recovery draft changed in another window. Check for changes before saving. Your open wheel is unchanged."
        : "Could not confirm the recovery draft. Check for changes or download a file before leaving.",
      "Check needed",
    );
  }
  async function read(preview = false) {
    if (active || sending) return;
    sending = true;
    const token = ++epoch;
    dismissRecovery();
    const base = fingerprint();
    status("Checking your account…");
    paint();
    try {
      const r = await window.callSpin("getRecovery", {});
      if (token !== epoch) return;
      if (r.status !== 200 && r.status !== 404) throw Error();
      let data;
      if (r.status === 200) {
        data = JSON.parse(r.record);
        if (
          !valid(data) ||
          data.area !== null ||
          data.preferences !== null ||
          !r.revision
        )
          throw Error();
      }
      current = data ? { revision: r.revision, data, record: r.record } : null;
      known = true;
      status(
        current
          ? "Preview the saved draft before replacing your work. Autosave is off."
          : "No recovery draft. Autosave is off.",
        current ? "Available" : "Off",
      );
      if (
        preview &&
        current &&
        base === fingerprint() &&
        !form.hidden &&
        !form.inert &&
        autosave.open
      ) {
        cancel();
        box.open = true;
        reviewCopy(current.data, base);
      }
    } catch {
      if (token === epoch) unavailable(false);
    } finally {
      sending = false;
      paint();
    }
  }
  async function flush() {
    if (!active || sending) return;
    clearTimeout(timer);
    const record = payload();
    if (record === current?.record) {
      status("Saved to your account.", "Saved");
      return;
    }
    if (
      !valid(JSON.parse(record)) ||
      new TextEncoder().encode(record).length > 48000
    ) {
      halt(
        "Check field lengths or download your draft. Autosave stopped.",
        "Not saved",
      );
      return;
    }
    const token = epoch;
    sending = true;
    status("Saving to your account…", "Saving");
    paint();
    try {
      const r = await window.callSpin("saveRecovery", {
        revision: current?.revision ?? null,
        record,
      });
      if (token !== epoch) return;
      if (r.status !== 200 || !r.revision) {
        unavailable(r.status === 409);
        return;
      }
      current = { revision: r.revision, record, data: JSON.parse(record) };
      if (payload() === record) status("Saved to your account.", "Saved");
      else schedule();
    } catch {
      if (token === epoch) unavailable(false);
    } finally {
      sending = false;
      paint();
    }
  }
  function schedule() {
    if (!active) return;
    clearTimeout(timer);
    status("Changes pending. Keep this window open.", "Pending");
    timer = setTimeout(flush, 650);
  }
  function pause() {
    dismissRecovery();
    if (!active) return;
    if (sending) known = false;
    halt(
      sending
        ? "A save was in progress. Check for changes."
        : "Autosave stopped. Only confirmed saves are in your account.",
      sending ? "Check needed" : "Off",
    );
  }
  recovery = {
    changed: () => {
      if (active) queueMicrotask(schedule);
    },
    pause,
  };
  function start() {
    if (!known || sending || active) return;
    ++epoch;
    active = true;
    paint();
    flush();
  }
  function confirmRecovery(action) {
    confirmAction = { action, base: payload() };
    ui("prompt").textContent =
      action === "clear"
        ? "Clear the saved recovery draft? Your open wheel and other copies stay here."
        : "Replace the recovery draft with this wheel and autosave edits from this window?";
    ui("confirm").hidden = false;
    ui("yes").focus();
  }
  ui("yes").onclick = async () => {
    if (!confirmAction || sending || active || !known || !current) return;
    const { action, base } = confirmAction;
    dismissRecovery();
    if (action === "start") {
      if (base === payload()) start();
      else status("The wheel changed. Review it before starting autosave.");
      return;
    }
    const token = ++epoch;
    sending = true;
    paint();
    try {
      const r = await window.callSpin("clearRecovery", {
        revision: current.revision,
      });
      if (token !== epoch) return;
      if (r.status !== 200) {
        unavailable(r.status === 409);
        return;
      }
      current = null;
      status("Recovery draft cleared. Your open wheel is unchanged.", "Off");
    } catch {
      if (token === epoch) unavailable(false);
    } finally {
      sending = false;
      paint();
    }
  };
  ui("no").onclick = dismissRecovery;
  ui("start").onclick = () => (current ? confirmRecovery("start") : start());
  ui("stop").onclick = pause;
  ui("clear").onclick = () => confirmRecovery("clear");
  ui("preview").onclick = () => read(true);
  ui("refresh").onclick = () => read();
  autosave.ontoggle = () => {
    dismissRecovery();
    if (autosave.open && !active) read();
  };
  window.addEventListener("pagehide", () => {
    pause();
    epoch++;
    known = false;
    current = null;
    paint();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && active && !sending) flush();
  });
  paint();
}
