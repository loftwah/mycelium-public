// Insert in mountSpinEditor after its DOM bindings. Keep the original editor's
// update, duplicate, remove and revision checks. Never export other preferences.
const portable = window !== window.top && window.origin === "null";
const fileArea = document.createElement("div");
fileArea.hidden = !portable;
fileArea.innerHTML = `<p class="note">Saved wheels stay in this window. Choose Save this wheel, then download the list before leaving. It includes disabled choices. Anyone with the file can read it.</p>
<div class="button-row" style="display:flex;gap:12px;flex-wrap:wrap;margin-block:12px"><button type="button" data-wheel-download disabled>Download wheels</button><button type="button" data-wheel-open>Load file</button></div>
<input type="file" accept=".json,application/json" data-wheel-input hidden>
<p role="status" class="note" data-wheel-note></p>
<div data-wheel-preview hidden><ol style="overflow-wrap:anywhere"></ol><div class="button-row" style="display:flex;gap:12px;flex-wrap:wrap;margin-block:12px"><button type="button" data-wheel-apply>Add wheels</button><button type="button" data-wheel-cancel>Cancel</button></div></div>`;
const container = find("saved-wheels").closest("details");
container.querySelector("summary").after(fileArea);
const notice = find("wheel-note"),
  downloadWheels = find("wheel-download"),
  fileInput = find("wheel-input"),
  preview = find("wheel-preview");
let generation = 0,
  pendingFile = null,
  savingFile = false;
const format = "maestro.wheels/1";
function clearPreview() {
  generation++;
  pendingFile = null;
  preview.hidden = true;
  preview.querySelector("ol").replaceChildren();
}
function wheelUpdate(text) {
  clearPreview();
  notice.textContent = text;
  downloadWheels.disabled = savingFile || !prefs.wheels.length;
  downloadWheels.textContent = "Download wheels (" + prefs.wheels.length + ")";
}
function validWheel(w) {
  const exact = (x, keys) =>
    x &&
    typeof x === "object" &&
    !Array.isArray(x) &&
    Object.keys(x).sort().join(" ") === keys;
  const id = (x) =>
    typeof x === "string" &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
  const plain = (x, n) =>
    typeof x === "string" &&
    x.length <= n &&
    !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(x);
  if (!exact(w, "draft id title") || !id(w.id)) return false;
  const d = w.draft;
  if (
    !exact(d, "bestOf choices preset question revision savedId") ||
    d.savedId !== w.id ||
    !id(d.revision) ||
    typeof d.preset !== "string" ||
    !Object.hasOwn(spinPresetById, d.preset) ||
    !plain(d.question, 100) ||
    !d.question.trim() ||
    ![d.question.trim(), d.question.trim() + " (copy)"].includes(w.title) ||
    !["number", "string"].includes(typeof d.bestOf) ||
    ![...bestOf.options].some((x) => x.value === String(d.bestOf)) ||
    !Array.isArray(d.choices) ||
    d.choices.length > spinChoiceLimit
  )
    return false;
  return (
    d.choices.every(
      (x) =>
        exact(x, "enabled label") &&
        typeof x.enabled === "boolean" &&
        plain(x.label, 56),
    ) && d.choices.filter((x) => x.enabled && x.label.trim()).length >= 2
  );
}
async function wheelCollection(change) {
  if (!portable) return deviceCollection(change);
  const wheels = structuredClone(prefs.wheels);
  const error = change?.(wheels);
  if (change && !error) {
    if (!wheels.every(validWheel))
      return {
        wheels: prefs.wheels,
        error:
          "Check the question and choices. Use plain text within the field limits.",
      };
    prefs.wheels = wheels;
    wheelUpdate(
      wheels.length
        ? "Download the updated list before closing."
        : "No wheels left in this window. Previous files stay on your device.",
    );
  }
  return { wheels, error };
}
downloadWheels.onclick = async () => {
  if (!portable || savingFile || !prefs.wheels.length) return;
  const text = JSON.stringify({ format, wheels: prefs.wheels });
  const blob = new Blob([text], { type: "application/json" });
  savingFile = downloadWheels.disabled = true;
  try {
    await window.saveToHost("spin-wheels.json", blob);
    if (text === JSON.stringify({ format, wheels: prefs.wheels }))
      notice.textContent = "Check your downloads for spin-wheels.json.";
  } catch {
    notice.textContent =
      "Download failed. Keep this window open and try again.";
  } finally {
    savingFile = false;
    downloadWheels.disabled = !prefs.wheels.length;
  }
};
find("wheel-open").onclick = () => fileInput.click();
find("wheel-cancel").onclick = () => {
  clearPreview();
  notice.textContent = "Cancelled. Your wheels are unchanged.";
  find("wheel-open").focus();
};
fileInput.onchange = async () => {
  const file = fileInput.files[0];
  fileInput.value = "";
  clearPreview();
  if (!file || !portable) return;
  const g = generation;
  try {
    if (file.size > 2 * 1024 * 1024) throw Error();
    const data = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      ),
    );
    if (g !== generation) return;
    if (
      data?.format !== format ||
      Object.keys(data).length !== 2 ||
      !Array.isArray(data.wheels) ||
      !data.wheels.length ||
      data.wheels.length > 24 ||
      !data.wheels.every(validWheel) ||
      new Set(data.wheels.map((w) => w.id)).size !== data.wheels.length
    )
      throw Error();
    const additions = [];
    for (const w of data.wheels) {
      const old = prefs.wheels.find((x) => x.id === w.id);
      if (!old) additions.push(w);
      else if (JSON.stringify(old) !== JSON.stringify(w)) {
        notice.textContent =
          "A different version is already here. No wheels added. Open this file in another window to compare.";
        return;
      }
    }
    if (!additions.length) {
      notice.textContent = "All these wheels are already here.";
      return;
    }
    if (prefs.wheels.length + additions.length > 24) {
      notice.textContent = "This would exceed 24 wheels. No wheels added.";
      return;
    }
    for (const w of additions) {
      const li = document.createElement("li");
      li.textContent = w.title + " · " + w.draft.choices.length + " choices";
      preview.querySelector("ol").append(li);
    }
    pendingFile = additions;
    preview.hidden = false;
    notice.textContent =
      "Review the new wheels. Your current draft will stay open.";
    find("wheel-apply").focus();
  } catch {
    if (g === generation)
      notice.textContent =
        "Cannot open this file. Choose a Spin wheels JSON file up to 2 MB. Your wheels are unchanged.";
  }
};
find("wheel-apply").onclick = () => {
  if (!pendingFile || !portable) return;
  refreshWheels([...pendingFile, ...prefs.wheels]);
  wheelUpdate("Added. Choose a saved wheel below to edit it.");
  find("saved-wheels").focus();
};
