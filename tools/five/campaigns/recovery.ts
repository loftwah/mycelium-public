import { shareXIntentUrl } from "./share-x-handoff.ts";
import images from "./images.json";

export const originals = `
<div id="campaign-media" hidden>
  <p id="campaign-format"></p>
  <div class="keys"><button id="campaign-image">Save original image</button>
  <button id="campaign-description">Save alt text</button></div>
  <output id="campaign-media-status" role="status"></output>
</div>`;
export function original({ el, x, active, save, sha }) {
  const asset = images[x.assetId];
  const info = el("media-status"),
    button = el("image");
  el("media").hidden = false;
  info.textContent = "";
  const matches =
    asset &&
    asset.revision === x.revision &&
    asset.sha256 === x.original?.sha256;
  button.disabled = !matches;
  el("format").textContent = matches
    ? asset.width +
      " × " +
      asset.height +
      " · " +
      asset.name.split(".").pop().toUpperCase() +
      " · " +
      Math.ceil(asset.bytes / 1024) +
      " KB. Check reuse rights before sharing."
    : "This artwork version has no matching original in the installation.";
  el("description").onclick = () =>
    save(
      x.assetId + "-alt.txt",
      x.alt + "\n",
      "text/plain;charset=utf-8",
      info,
    );
  button.onclick = async () => {
    if (!active() || button.disabled || !matches) return;
    button.disabled = true;
    info.textContent = "Checking the original image…";
    try {
      const response = await fetch("./campaign-originals/" + asset.name, {
        cache: "no-store",
        redirect: "error",
      });
      if (!response.ok) throw Error();
      const bytes = await response.arrayBuffer();
      if (
        bytes.byteLength !== asset.bytes ||
        (await sha(bytes)) !== asset.sha256
      )
        throw Error();
      if (active())
        await save(
          asset.name,
          new Blob([bytes], { type: asset.mime }),
          asset.mime,
          info,
        );
    } catch {
      if (active())
        info.textContent =
          "Original missing or changed. No preview was substituted. Try again or check Maestro.";
    } finally {
      if (active()) button.disabled = false;
    }
  };
}

export const recovery = `
<div class="keys"><button class="primary" id="campaign-intent">Prepare X review link</button>
<button id="campaign-report-post">I posted this draft</button></div>
<output role="status" id="campaign-post-state"></output>
<div id="campaign-intent-box" hidden>
<label for="campaign-intent-url">Review link with draft text</label>
<textarea readonly id="campaign-intent-url"></textarea>
<p>Copy this link into your browser to review the text in X. Opening it sends your draft to X. Add the image and alt text there.</p>
<button id="campaign-copy-intent">Copy review link</button>
<output role="status" id="campaign-link-note"></output>
</div>
<details id="campaign-recovery"><summary>Save or resume an X draft</summary>
<label class="include"><input type="checkbox" autocomplete="off" id="campaign-keep">Keep edits and status in this tab</label>
<p id="campaign-storage"></p>
<p>The file includes your caption, campaign and posting note. Anyone with the file can read it.</p>
<button id="campaign-backup">Save draft and status</button>
<label for="campaign-restore">Open saved draft</label><input type="file" id="campaign-restore" accept=".json,application/json">
<output role="status" id="campaign-recovery-note"></output>
<div id="campaign-pending" hidden>
<label for="campaign-preview">Saved caption</label><textarea id="campaign-preview" readonly></textarea>
<div class="keys"><button id="campaign-apply">Use saved draft</button>
<button id="campaign-earlier">Save as text</button><button id="campaign-cancel">Cancel</button></div>
</div></details>`;

export function restoreX({
  el,
  p,
  c,
  draft,
  save,
  active,
  edits,
  notes,
  key,
  sync,
}) {
  const caption = el("caption"),
    keep = el("keep"),
    storage = el("storage"),
    status = el("post-state");
  const record = el("report-post"),
    intent = el("intent"),
    box = el("intent-box"),
    note = el("recovery-note");
  const other = el("other"),
    checked = el("checked");
  const format = "maestro.campaign-draft/1",
    scope = JSON.stringify([
      draft.record.revision,
      draft.link,
      draft.record.credit,
      c.caption,
    ]);
  const storageKey = "maestro-x-draft/" + p.id;
  const warning =
    "Anyone using this tab can read saved edits. Uncheck to remove the saved copy.";
  let opted = false,
    raw = null,
    current = notes.get(key) ?? { state: "ready", check: false },
    pending = null,
    attempt = 0;
  const snapshot = () => ({
    format,
    campaign: p.id,
    scope,
    caption: caption.value,
    ...current,
  });
  const valid = (v) =>
    v &&
    Object.keys(v).sort().join(" ") ===
      "campaign caption check format scope state" &&
    v.format === format &&
    typeof v.campaign === "string" &&
    typeof v.caption === "string" &&
    v.caption.length <= caption.maxLength &&
    !v.caption.includes("\r") &&
    typeof v.scope === "string" &&
    ["ready", "requested", "reported"].includes(v.state) &&
    typeof v.check === "boolean";
  const matches = (v) => v.campaign === p.id && v.scope === scope;
  function dismiss() {
    attempt++;
    pending = null;
    el("pending").hidden = true;
    el("preview").value = "";
    note.textContent = "";
  }
  function preview(v) {
    pending = v;
    el("pending").hidden = false;
    el("preview").value = v.caption;
    el("apply").hidden = !matches(v);
    note.textContent = matches(v)
      ? "Replacing your edits will also restore the saved note. Status · " +
        v.state +
        ". Check X before posting."
      : "Different campaign or artwork version. Save the previous caption as text. Your draft is unchanged.";
  }
  function write() {
    if (!opted) return;
    try {
      if (sessionStorage.getItem(storageKey) !== raw) throw Error();
      const text = JSON.stringify(snapshot());
      sessionStorage.setItem(storageKey, text);
      raw = text;
      storage.textContent = warning;
    } catch {
      opted = keep.checked = false;
      storage.textContent =
        "Saving paused. The stored copy changed or is unavailable. Save a file before leaving.";
    }
  }
  function update() {
    notes.set(key, current);
    const reported = current.state === "reported",
      invalid = el("save").disabled;
    record.disabled = invalid;
    record.textContent = reported ? "Undo my note" : "I posted this draft";
    checked.hidden = !current.check;
    intent.hidden = reported || current.check;
    intent.disabled = invalid;
    box.hidden = true;
    el("intent-url").value = "";
    el("link-note").textContent = "";
    status.textContent = reported
      ? "You marked this draft as posted. X has not verified it."
      : current.check
        ? "Check X and your scheduled posts before trying again."
        : invalid
          ? "Add a caption to continue."
          : current.state === "requested"
            ? "Review link prepared. Posting is unconfirmed. Check X before retrying."
            : "Draft ready. Nothing has been sent.";
    write();
  }
  dismiss();
  el("recovery").open = false;
  el("restore").value = "";
  keep.disabled = keep.checked = false;
  storage.textContent = warning;
  try {
    raw = sessionStorage.getItem(storageKey);
    if (raw !== null) {
      const v = JSON.parse(raw);
      if (!valid(v)) throw Error();
      if (matches(v) && !notes.has(key) && !edits.has(key)) {
        opted = keep.checked = true;
        caption.value = v.caption;
        current = { state: v.state, check: v.check };
        sync();
      } else if (matches(v) && JSON.stringify(snapshot()) === raw) {
        opted = keep.checked = true;
      } else {
        preview(v);
        el("recovery").open = true;
        storage.textContent =
          "A previous draft is available. Saving is paused until you choose to replace it.";
      }
    }
  } catch {
    keep.disabled = true;
    storage.textContent =
      "Tab storage is unavailable. Save a file before leaving.";
  }
  keep.onchange = () => {
    if (!active()) return;
    opted = keep.checked;
    if (opted) return write();
    try {
      if (sessionStorage.getItem(storageKey) !== raw) throw Error();
      sessionStorage.removeItem(storageKey);
      raw = null;
      storage.textContent =
        "Saved copy cleared. Your current edits are still here.";
    } catch {
      storage.textContent =
        "Could not clear the saved copy. Check the latest version.";
    }
  };
  const changed = () => {
    dismiss();
    current.state = "ready";
    update();
  };
  caption.oninput = () => {
    sync();
    changed();
  };
  el("reset").onclick = () => {
    caption.value = c.caption;
    sync();
    changed();
  };
  const advice = other.onchange;
  other.onchange = () => {
    advice();
    current.check = current.check || !checked.hidden;
    update();
  };
  checked.onclick = () => {
    current.check = false;
    other.value = "";
    advice();
    update();
  };
  record.onclick = () => {
    current.state = current.state === "reported" ? "ready" : "reported";
    update();
  };
  intent.onclick = () => {
    if (!active() || intent.disabled || intent.hidden) return;
    current.state = "requested";
    update();
    el("intent-url").value = shareXIntentUrl(el("text").value);
    box.hidden = false;
  };
  el("copy-intent").onclick = async () => {
    const field = el("intent-url"),
      text = field.value;
    if (!active() || box.hidden || !text) return;
    try {
      await navigator.clipboard.writeText(text);
      if (active() && field.value === text)
        el("link-note").textContent = "Link copied.";
    } catch {
      if (active() && field.value === text) {
        field.select();
        el("link-note").textContent = "Use Copy on the selected link.";
      }
    }
  };
  el("backup").onclick = () =>
    save(
      p.id + "-x-work.json",
      JSON.stringify(snapshot(), null, 2),
      "application/json",
      note,
    );
  el("restore").onchange = async () => {
    const input = el("restore"),
      file = input.files[0];
    input.value = "";
    dismiss();
    if (!file) return;
    const n = attempt;
    try {
      if (file.size > 65536) throw Error();
      const v = JSON.parse(
        new TextDecoder("utf-8", { fatal: true }).decode(
          await file.arrayBuffer(),
        ),
      );
      if (!valid(v)) throw Error();
      if (active() && n === attempt) preview(v);
    } catch {
      if (active() && n === attempt)
        note.textContent =
          "Cannot open this draft. Choose a valid campaign file up to 64 KB. Your edits are unchanged.";
    }
  };
  el("cancel").onclick = dismiss;
  el("earlier").onclick = () =>
    pending &&
    save(
      "previous-campaign.txt",
      pending.caption,
      "text/plain;charset=utf-8",
      note,
    );
  el("apply").onclick = () => {
    if (!pending || !matches(pending) || !active()) return;
    caption.value = pending.caption;
    current = { state: pending.state, check: pending.check || current.check };
    other.value = "";
    advice();
    dismiss();
    sync();
    update();
    note.textContent = "Draft restored. Check the caption and posting note.";
  };
  update();
}
