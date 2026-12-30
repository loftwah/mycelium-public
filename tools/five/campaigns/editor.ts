import {
  portfolioBlueskyText,
  blueskyUsage,
  campaignFile,
} from "./share-text.ts";
import { recovery, restoreX } from "./recovery.ts";
import { campaignReminder } from "./campaign-reminder.ts";
import { xAdvice, xTemplate, xTotals, xEstimate } from "./x-campaign-review.ts";

export const editing = `
<details id="campaign-editor"><summary>Edit the caption</summary>
<label for="campaign-caption">Your words</label>
<textarea id="campaign-caption" maxlength="4000"></textarea>
<button id="campaign-reset">Restore original</button>
<p>Changes stay here while Share is open. Download your draft before leaving the app.</p></details>`;
export const extra = `
<details id="campaign-addresses"><summary>Direct and short links</summary>
<label for="campaign-direct">DIRECT LINK</label><textarea id="campaign-direct" readonly></textarea>
<button id="campaign-copy-direct">Copy direct link</button>
<label for="campaign-managed">SHORT LINK</label><textarea id="campaign-managed" readonly></textarea>
<button id="campaign-copy-managed">Copy short link</button>
<p>The short link expires when Maestro removes this version. A direct link can still open.</p>
<output role="status" id="campaign-copied"></output></details>
<details id="campaign-calendar"><summary>Remind me to review</summary>
<label for="campaign-time" id="campaign-zone"></label>
<input id="campaign-time" type="datetime-local">
<label class="include"><input type="checkbox" id="campaign-include">Include draft and image description</label>
<p>Anyone with access to the event can read included text. Import the file into your calendar. Nothing posts automatically.</p>
<button id="campaign-ics">Download reminder</button><output role="status" id="campaign-when"></output></details>
<details id="campaign-x"><summary>Review for X</summary>
<label for="campaign-alt">Image alt text</label><textarea id="campaign-alt" readonly></textarea>
<button id="campaign-copy-alt">Copy alt text</button><output role="status" id="campaign-alt-note"></output>
<p>Check image rights, attach the image and add the description yourself. Share makes no X requests.</p>
<label for="campaign-volume">Example post count at US$0.20 each</label><input id="campaign-volume" type="number" min="0" max="9999">
<output id="campaign-quote"></output>
<label for="campaign-other">If another tool failed</label>
<select id="campaign-other"><option value="">Select a result</option><option value="timeout">Timed out</option><option value="budget">Over budget</option><option value="credit">No credits</option><option value="401">Sign-in failed (401)</option><option value="403">Access denied (403)</option><option value="429">Rate limited (429)</option><option value="review">Waiting for app review</option><option value="expired">Connection expired</option></select>
<output role="status" id="campaign-advice"></output>
<button id="campaign-checked" hidden>I checked X and scheduled posts</button>
${recovery}
<p>Use daily UTC counts for this link only. Leave out personal data and days you did not measure. Files stay in this browser. Each import replaces the last one.</p>
<button id="campaign-template">Download CSV template</button>
<label for="campaign-file">Open daily totals</label><input type="file" accept=".csv,text/csv" id="campaign-file">
<output id="campaign-report" role="status"></output><button id="campaign-clear" hidden>Clear totals</button></details>`;

export function edit({ el, p, c, x, draft, save, active, edits, notes }) {
  const title = p.title + " · " + c.label,
    key = draft.record.stamp,
    caption = el("caption"),
    result = el("result");
  for (const id of ["calendar", "addresses", "x", "editor"])
    el(id).open = false;
  caption.value = edits.get(key) ?? c.caption;
  const sync = () => {
    const text = caption.value.trim()
      ? portfolioBlueskyText(caption.value, {
          credit: x.credit,
          projectUrl: draft.link,
        })
      : "";
    const usage = blueskyUsage(text);
    const valid = !!text && (!draft.limit || usage.withinLimit);
    el("text").value = text;
    el("count").textContent =
      (draft.limit ? usage.count + " / " + draft.limit + " graphemes · " : "") +
      (c.id === "bluesky" ? "Maestro short link" : "Direct link") +
      " · Nothing is posted.";
    el("save").disabled = el("copy").disabled = !valid;
    caption.setAttribute("aria-invalid", String(!valid));
    el("reset").disabled = caption.value === c.caption;
    if (el("reset").disabled) edits.delete(key);
    else edits.set(key, caption.value);
    result.textContent = !text
      ? "Write a caption or restore the original."
      : !valid
        ? "Shorten the caption to fit Bluesky."
        : "";
    el("when").textContent = "";
  };
  caption.oninput = sync;
  el("reset").onclick = () => {
    caption.value = c.caption;
    sync();
  };
  sync();
  el("save").onclick = () =>
    save(
      draft.fileName,
      campaignFile(title, el("text").value, x.alt, x.sourceUrl),
      "text/plain;charset=utf-8",
    );
  for (const id of ["direct", "managed", "alt"]) {
    const field = el(id),
      feedback = el(id === "alt" ? "alt-note" : "copied");
    field.value = draft.record[id];
    feedback.textContent = "";
    el("copy-" + id).onclick = async () => {
      try {
        await navigator.clipboard.writeText(field.value);
        if (active()) feedback.textContent = "Copied.";
      } catch {
        if (active()) {
          field.focus();
          field.select();
          feedback.textContent = "Use Copy on the selection.";
        }
      }
    };
  }
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  el("calendar").hidden = !zone;
  el("zone").textContent = "Review time in " + zone;
  el("include").checked = false;
  el("time").value = "";
  el("calendar").oninput = () => (el("when").textContent = "");
  el("ics").onclick = async () => {
    const include = el("include").checked;
    if (!el("time").value) {
      el("when").textContent = "Choose a date and time.";
      return;
    }
    if (include && el("save").disabled) {
      el("when").textContent = "Check your caption first.";
      return;
    }
    try {
      const content = campaignReminder({
        title,
        local: el("time").value,
        zone,
        page:
          "https://composer.loftwah.com/share/campaigns/" +
          p.id +
          "?placement=" +
          c.id,
        draft: include ? el("text").value + "\n\n" + x.alt : undefined,
      });
      await save(
        "campaign-review.ics",
        content,
        "text/calendar;charset=utf-8",
        el("when"),
      );
    } catch (e) {
      el("when").textContent = e.message;
    }
  };
  el("x").hidden = c.id !== "x";
  const file = el("file"),
    report = el("report");
  let attempt = 0;
  const clear = () => {
    attempt++;
    file.value = "";
    report.textContent = "";
    el("clear").hidden = true;
  };
  clear();
  if (c.id !== "x") return;
  const volume = el("volume");
  volume.value = "1";
  volume.oninput = () => {
    const v = xEstimate(volume.value);
    el("quote").textContent = v
      ? "Example US$" + v.exampleUSD + " · No charge here."
      : "Enter a whole number from 0 to 9,999.";
  };
  volume.oninput();
  const other = el("other");
  other.value = "";
  el("checked").hidden = true;
  el("advice").textContent = "";
  other.onchange = () => {
    const a = xAdvice(other.value);
    el("advice").textContent = other.value ? a.message : "";
    if (other.value && a.checkFirst) el("checked").hidden = false;
  };
  el("checked").onclick = () => {
    el("checked").hidden = true;
    other.value = "";
    other.onchange();
  };
  restoreX({ el, p, c, draft, save, active, edits, notes, key, sync });
  el("template").onclick = () =>
    save(
      "campaign-totals.csv",
      xTemplate(draft.link),
      "text/csv;charset=utf-8",
      report,
    );
  el("clear").onclick = clear;
  file.onchange = async () => {
    const f = file.files[0];
    clear();
    if (!f) return;
    const ticket = attempt;
    el("clear").hidden = false;
    try {
      if (f.size > 131072)
        throw Error("Use the template and include up to 732 daily totals.");
      const text = await f.text();
      if (ticket !== attempt || !active()) return;
      const t = xTotals(draft.link, text);
      report.textContent =
        t.from +
        " to " +
        t.through +
        " · " +
        t.days +
        " UTC day(s) · Clicks " +
        (t.click ?? "unknown") +
        " · Page loads " +
        (t.landing ?? "unknown");
    } catch (e) {
      if (ticket === attempt && active())
        report.textContent = /^(Check row|Use the template)/.test(e.message)
          ? e.message
          : "Could not read this CSV.";
    }
  };
}
