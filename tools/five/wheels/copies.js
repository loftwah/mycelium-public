// Installed editor only. Keep the window, downloaded files and account separate.
const copies = document.createElement("details");
copies.className = "oyster-wheels";
copies.innerHTML = `<summary>My Oyster wheels</summary>
<p class="note">Save a private copy to your Oyster account. Includes the question, rounds and all choices, even blank or disabled ones. Changes stay in this window until you save again.</p>
<label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" data-copy-prefs autocomplete="off" style="width:20px;height:20px">Include favourites, recent presets and food preferences</label>
<label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" data-copy-area autocomplete="off" style="width:20px;height:20px">Include my suburb, town or postcode</label>
<div style="display:flex;gap:10px;flex-wrap:wrap;margin-block:12px"><button type="button" data-copy-add>Save new copy</button><button type="button" data-copy-list>Refresh list</button></div>
<label>My copies <span data-copy-count></span><select data-copy-id style="display:block;width:100%;min-width:0;min-height:44px;font-size:16px;margin-block:6px"></select></label>
<div style="display:flex;gap:10px;flex-wrap:wrap;margin-block:12px"><button type="button" data-copy-view>Preview</button><button type="button" data-copy-update>Update selected</button><button type="button" data-copy-remove>Remove</button></div>
<div data-copy-confirm hidden><p class="note" data-copy-prompt style="overflow-wrap:anywhere"></p><div style="display:flex;gap:10px;flex-wrap:wrap"><button type="button" data-copy-yes>Confirm</button><button type="button" data-copy-no>Cancel</button></div></div>
<p class="note" role="status" data-copy-status></p>`;
if (mark) copies.querySelector("summary").prepend(mark.cloneNode(true));
for (const key of container
  .getAttributeNames()
  .filter((k) => k.startsWith("data-astro-cid-")))
  for (const el of [copies, ...copies.querySelectorAll("summary,p")])
    el.setAttribute(key, "");
box.after(copies);
const el = (k) => find("copy-" + k),
  selectCopy = el("id"),
  info = el("status");
let busy = false,
  items = [],
  confirmation;
const selected = () => items.find((x) => x.id === selectCopy.value);
const clearFlags = () => {
  el("prefs").checked = el("area").checked = false;
};
function controls() {
  for (const e of copies.querySelectorAll("button,input,select"))
    e.disabled = busy;
  for (const key of ["view", "update", "remove"])
    el(key).disabled = busy || !selected();
  selectCopy.disabled = busy || !items.length;
}
function dismiss() {
  confirmation = null;
  el("confirm").hidden = true;
}
function currentCopy() {
  const v = snapshot();
  if (!el("prefs").checked) v.preferences = null;
  if (!el("area").checked) v.area = null;
  return v;
}
function renderCopies(id) {
  selectCopy.replaceChildren(new Option("Choose a copy", ""));
  for (const [i, x] of items.entries())
    selectCopy.add(new Option(items.length - i + " · " + x.title, x.id));
  selectCopy.value = items.some((x) => x.id === id) ? id : "";
  el("count").textContent = items.length + " / 24";
}
async function runCopy(fn) {
  if (busy) return;
  busy = true;
  dismiss();
  controls();
  info.textContent = "Contacting Oyster…";
  try {
    await fn();
  } catch {
    info.textContent =
      "Could not confirm the result. Refresh the list before retrying. Your open wheel is still here.";
  } finally {
    busy = false;
    controls();
  }
}
async function reloadCopies() {
  const result = await window.callSpin("myWheels", {});
  if (result.status !== 200 || !Array.isArray(result.items)) throw Error();
  items = result.items;
  // A fresh list never upgrades a previously selected revision silently.
  renderCopies("");
  info.textContent = items.length
    ? "Choose a copy to review, update or remove."
    : "No copies saved to this account.";
}
copies.ontoggle = () => {
  clearFlags();
  dismiss();
  if (copies.open) runCopy(reloadCopies);
};
el("list").onclick = () => runCopy(reloadCopies);
selectCopy.onchange = () => {
  dismiss();
  controls();
  info.textContent = "";
};
for (const k of ["area", "prefs"]) el(k).onchange = dismiss;
el("view").onclick = () =>
  runCopy(async () => {
    const row = selected(),
      base = fingerprint();
    cancel();
    const seq = generation;
    const r = await window.callSpin("openWheel", { id: row.id });
    if (r.status !== 200 || row.revision !== r.revision || r.id !== row.id) {
      info.textContent = "This copy changed or was removed. Refresh the list.";
      return;
    }
    const v = JSON.parse(r.record);
    if (!valid(v)) throw Error();
    if (
      seq !== generation ||
      base !== fingerprint() ||
      form.inert ||
      form.hidden
    ) {
      info.textContent = "Your draft changed. Preview again.";
      return;
    }
    box.open = true;
    reviewCopy(v, base);
    info.textContent =
      "Review the choices under Unfinished wheel. Replace draft loads them here.";
  });
function writeCopy(row, remove = false) {
  const v = currentCopy();
  if (!remove && !valid(v)) {
    info.textContent = "Check the question and choices before saving.";
    return;
  }
  const record = JSON.stringify(v);
  if (!remove && new TextEncoder().encode(record).length > 48000) {
    info.textContent = "This copy is too large. Download a draft instead.";
    return;
  }
  const args = row ? { id: row.id, revision: row.revision } : {};
  if (!remove) args.record = record;
  clearFlags();
  runCopy(async () => {
    const r = await window.callSpin(
      remove ? "removeWheel" : "storeWheel",
      args,
    );
    if (r.status === 409) {
      info.textContent =
        "This copy changed or was removed. Refresh the list or save a new copy.";
      return;
    }
    if (r.status === 422) {
      info.textContent =
        "You have 24 copies. Remove one before saving another.";
      return;
    }
    if (r.status !== 200) throw Error();
    if (row) items = items.filter((x) => x.id !== row.id);
    if (!remove)
      items.unshift({
        id: r.id,
        revision: r.revision,
        title: v.wheel.question.trim() || "Untitled draft",
      });
    renderCopies(remove ? "" : r.id);
    info.textContent = remove
      ? "Copy removed. Your open wheel is unchanged."
      : "Copy saved to your Oyster account.";
  });
}
el("add").onclick = () => writeCopy(null);
function confirmChange(remove) {
  const row = selected();
  if (!row) return;
  confirmation = { row, remove, base: JSON.stringify(currentCopy()) };
  el("prompt").textContent = remove
    ? "Remove “" +
      row.title +
      "” from your account? Your open wheel stays here."
    : "Replace “" +
      row.title +
      "” with the current wheel? Unchecked preferences and location will be left out of the new copy.";
  el("confirm").hidden = false;
  el("yes").focus();
}
el("update").onclick = () => confirmChange(false);
el("remove").onclick = () => confirmChange(true);
el("no").onclick = dismiss;
el("yes").onclick = () => {
  if (!confirmation) return;
  const { row, remove, base } = confirmation;
  dismiss();
  if (
    selected() !== row ||
    (!remove && base !== JSON.stringify(currentCopy()))
  ) {
    info.textContent = "Your selection or draft changed. Check it again.";
    return;
  }
  writeCopy(row, remove);
};
renderCopies("");
controls();

/* installed recovery */
