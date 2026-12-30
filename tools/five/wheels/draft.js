// The installed frame cannot use origin storage. Keep incomplete configurations
// independent from saved wheel IDs, ongoing draws and archive credits.
if (portable) {
  const box = document.createElement("details");
  box.className = "unfinished-wheel";
  box.innerHTML = `<summary>Unfinished wheel</summary>
 <p class="note">Take the current question, rounds and all choices to another browser. Even blank and disabled choices are included. Anyone with the file can read it.</p>
 <label style="display:flex;gap:10px;align-items:center;min-height:44px"><input style="width:20px;height:20px" type="checkbox" autocomplete="off" data-draft-prefs>Include favourites, recent presets and food preferences</label>
 <label style="display:flex;gap:10px;align-items:center;min-height:44px"><input style="width:20px;height:20px" type="checkbox" autocomplete="off" data-draft-area>Include my suburb, town or postcode</label>
 <div style="display:flex;gap:12px;flex-wrap:wrap;margin-block:12px"><button type="button" data-draft-save>Download draft</button><button type="button" data-draft-open>Load draft</button></div>
 <input type="file" hidden accept=".json,application/json" data-draft-file>
 <p class="note" role="status" data-draft-note></p>
 <div hidden data-draft-review style="overflow-wrap:anywhere"><strong></strong><p></p><ol style="max-height:160px;overflow:auto;padding:10px 10px 10px 38px;border:1px solid var(--color-border,currentColor);border-radius:10px" tabindex="0" aria-label="Choices in draft"></ol>
 <div style="display:flex;gap:12px;flex-wrap:wrap;margin-block:12px"><button type="button" data-draft-apply>Replace draft</button><button type="button" data-draft-cancel>Cancel</button></div></div>
 <button type="button" hidden data-draft-back>Undo import</button>`;
  const mark = container.querySelector("summary svg")?.cloneNode(true);
  if (mark) box.querySelector("summary").prepend(mark);
  for (const key of container
    .getAttributeNames()
    .filter((key) => key.startsWith("data-astro-cid-"))) {
    for (const el of [box, ...box.querySelectorAll("summary,p")])
      el.setAttribute(key, "");
  }
  container.after(box);
  const field = (k) => find("draft-" + k);
  const note = field("note"),
    review = field("review"),
    input = field("file"),
    back = field("back");
  const version = "maestro.spin-draft/1";
  const draftCopy = () => ({
    preset: draft.preset,
    question: question.value,
    bestOf: bestOf.value,
    choices: structuredClone(draft.choices),
  });
  const settings = () => ({
    favourites: [...prefs.favourites],
    recent: [...prefs.recent],
    tastes: [...pickedTastes],
  });
  const snapshot = () => ({
    format: version,
    wheel: draftCopy(),
    preferences: settings(),
    area: suburb.value,
  });
  const fingerprint = () =>
    JSON.stringify([
      snapshot(),
      draft.savedId,
      draft.revision,
      prefs.draft,
      usingDraft,
    ]);
  const text = (s, n) =>
    typeof s === "string" &&
    s.length <= n &&
    !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(s);
  const shape = (x, k) =>
    x &&
    typeof x === "object" &&
    !Array.isArray(x) &&
    Object.keys(x).sort().join(" ") === k;
  const preset = (s) =>
    typeof s === "string" && Object.hasOwn(spinPresetById, s);
  const set = (a, n, test) =>
    Array.isArray(a) &&
    a.length <= n &&
    new Set(a).size === a.length &&
    a.every(test);
  function valid(v) {
    if (
      !shape(v, "area format preferences wheel") ||
      v.format !== version ||
      !(v.area === null || text(v.area, 80))
    )
      return false;
    const w = v.wheel,
      p = v.preferences;
    return (
      shape(w, "bestOf choices preset question") &&
      preset(w.preset) &&
      text(w.question, 100) &&
      [...bestOf.options].some((o) => o.value === w.bestOf) &&
      Array.isArray(w.choices) &&
      w.choices.length <= spinChoiceLimit &&
      w.choices.every(
        (c) =>
          shape(c, "enabled label") &&
          typeof c.enabled === "boolean" &&
          text(c.label, 56),
      ) &&
      (p === null ||
        (shape(p, "favourites recent tastes") &&
          set(
            p.favourites,
            Object.keys(spinPresetById).length,
            (x) => preset(x) && x !== "custom",
          ) &&
          set(p.recent, 8, preset) &&
          set(p.tastes, tasteButtons.length, (k) =>
            tasteButtons.some((b) => b.dataset.taste === k),
          )))
    );
  }
  let generation = 0,
    pending,
    previous;
  function cancel() {
    generation++;
    pending = undefined;
    review.hidden = true;
    review.querySelector("strong").textContent = "";
    review.querySelector("p").textContent = "";
    review.querySelector("ol").replaceChildren();
  }
  function forget() {
    previous = undefined;
    back.hidden = true;
  }
  function edit() {
    if (pending) {
      cancel();
      note.textContent =
        "Your draft changed. Load the file again to review it.";
    } else generation++;
    if (previous && previous.after !== fingerprint()) forget();
  }
  form.addEventListener("input", (e) => {
    if (
      !box.contains(e.target) &&
      !copies.contains(e.target) &&
      !autosave.contains(e.target)
    )
      queueMicrotask(edit);
  });
  form.addEventListener("click", (e) => {
    if (
      !box.contains(e.target) &&
      !copies.contains(e.target) &&
      !autosave.contains(e.target) &&
      e.target.closest("button")
    )
      queueMicrotask(edit);
  });
  field("save").onclick = async () => {
    const v = snapshot();
    if (!field("prefs").checked) v.preferences = null;
    if (!field("area").checked) v.area = null;
    if (!valid(v)) {
      note.textContent = "Check the text and field lengths before saving.";
      return;
    }
    field("prefs").checked = field("area").checked = false;
    field("save").disabled = true;
    try {
      await window.saveToHost(
        "spin-draft.json",
        new Blob([JSON.stringify(v)], { type: "application/json" }),
      );
      note.textContent = "Check your downloads for spin-draft.json.";
    } catch {
      note.textContent = "Could not save. Keep this window open and try again.";
    } finally {
      field("save").disabled = false;
    }
  };
  box.addEventListener("toggle", () => {
    if (!box.open) {
      cancel();
      field("prefs").checked = field("area").checked = false;
      note.textContent = "";
    }
  });
  field("open").onclick = () => input.click();
  field("cancel").onclick = () => {
    cancel();
    note.textContent = "Cancelled. Your draft is unchanged.";
    field("open").focus();
  };
  function reviewCopy(v, base) {
    pending = { base, v };
    message.textContent = "";
    review.querySelector("ol").scrollTop = 0;
    review.querySelector("strong").textContent =
      v.wheel.question || "Blank question";
    review.querySelector("p").textContent =
      [...bestOf.options].find((o) => o.value === v.wheel.bestOf).textContent +
      " · " +
      v.wheel.choices.length +
      " choices. " +
      (v.preferences
        ? "Replace favourites, recent presets and food preferences. "
        : "Keep my preferences. ") +
      (v.area === null
        ? "Keep my area."
        : "Replace area with " + (v.area || "an empty field") + ".");
    for (const c of v.wheel.choices) {
      const row = document.createElement("li");
      row.textContent =
        (c.label || "Blank choice") + (c.enabled ? "" : " (off)");
      review.querySelector("ol").append(row);
    }
    note.textContent =
      "Check what will replace your draft. Saved wheels and scores stay separate.";
    review.hidden = false;
    field("apply").focus();
  }
  input.onchange = async () => {
    const f = input.files[0];
    input.value = "";
    cancel();
    if (!f) return;
    const n = generation,
      base = fingerprint();
    try {
      if (f.size > 131072) throw Error();
      const v = JSON.parse(
        new TextDecoder("utf-8", { fatal: true }).decode(await f.arrayBuffer()),
      );
      if (n !== generation || base !== fingerprint()) return;
      if (!valid(v)) throw Error();
      reviewCopy(v, base);
    } catch {
      if (n === generation)
        note.textContent =
          "Cannot open this draft. Choose a Spin draft up to 128 KB. Nothing changed.";
    }
  };
  function restoreDraft(v, old) {
    if (v.preferences) {
      prefs.favourites = v.preferences.favourites;
      prefs.recent = v.preferences.recent;
      pickedTastes.clear();
      for (const k of v.preferences.tastes) pickedTastes.add(k);
      storeField("favourites", prefs.favourites);
      storeField("recent", prefs.recent);
      storeField("tastes", [...pickedTastes]);
    }
    if (v.area !== null) {
      suburb.value = v.area;
      storeField("suburb", v.area.trim());
    }
    prefs.draft = structuredClone(old ? old.resume : v.wheel);
    storeField("draft", prefs.draft);
    showDraft(
      structuredClone(old ? old.original : v.wheel),
      old ? old.using : true,
    );
    if (!v.wheel.question) {
      question.value = "";
      update(false);
    }
    field("prefs").checked = field("area").checked = false;
    message.textContent = old
      ? "Previous draft restored."
      : "Draft loaded. Review the choices before playing.";
  }
  field("apply").onclick = () => {
    if (!pending || form.inert || form.hidden) return;
    if (pending.base !== fingerprint()) {
      cancel();
      note.textContent = "Your draft changed. Load the file again.";
      return;
    }
    const { v } = pending;
    cancel();
    previous = {
      v: snapshot(),
      resume: structuredClone(prefs.draft),
      using: usingDraft,
      original: structuredClone(draft),
    };
    undo.dispatchEvent(new CustomEvent("board-replace", { detail: previous }));
    restoreDraft(v);
    previous.after = fingerprint();
    back.hidden = false;
    back.focus();
    note.textContent = "Loaded. Undo is available until the next edit.";
  };
  back.onclick = () => {
    if (!previous) return;
    const old = previous;
    forget();
    cancel();
    if (old.after !== fingerprint()) {
      note.textContent = "Your draft changed. Undo would overwrite it.";
      return;
    }
    restoreDraft(old.v, old);
    undo.dispatchEvent(new CustomEvent("board-restore", { detail: old }));
    note.textContent = "Import undone.";
    question.focus();
  };
}
