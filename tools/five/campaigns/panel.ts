import { originals, original } from "./recovery.ts";
import { edit, editing, extra } from "./editor.ts";
import {
  shareCampaigns,
  campaignDraft,
  campaignCodes,
} from "./share-campaigns.ts";

export function install(nav, items, sha) {
  const edits = new Map(),
    notes = new Map();
  const button = document.createElement("button");
  button.id = "campaigns";
  button.textContent = "Campaigns";
  button.type = "button";
  button.setAttribute("aria-haspopup", "dialog");
  nav.querySelector(".station").append(button);
  const panel = document.createElement("dialog") as HTMLDialogElement & {
    kitFor: (id: string) => null | ((trigger: HTMLButtonElement) => void);
  };
  panel.id = "campaign-room";
  panel.setAttribute("aria-labelledby", "campaign-heading");
  panel.innerHTML = `<style>
 #campaign-room{box-sizing:border-box;margin:auto;width:min(960px,96vw);max-height:94dvh;overflow:auto;overscroll-behavior:contain;padding:0;border:1px solid #555c67;border-radius:15px;background:#202327;color:#fbfbfc;font:500 15px/1.42 system-ui;overflow-wrap:anywhere;color-scheme:dark}
 #campaign-room::backdrop{background:#07090bde}
 #campaign-room *{box-sizing:border-box;min-width:0}
 #campaign-room header,#campaign-room .keys{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
 #campaign-room header{position:sticky;top:0;background:#15171beF;justify-content:space-between;padding:10px 18px;z-index:1}
 #campaign-room h2{font:700 18px system-ui;color:white;margin:0}
 #campaign-room button,#campaign-room select,#campaign-room textarea,#campaign-room input{background:#edf0f4;color:#16181b;min-height:44px;border:0;border-radius:7px;font:650 14px system-ui;padding:10px;max-width:100%;cursor:pointer}
 #campaign-room button.primary{background:#ff9861}
 #campaign-room :focus-visible{outline:3px solid #a9d9ff;outline-offset:2px}
 #campaign-room button:disabled{opacity:.5}
 #campaign-room label,#campaign-room small{display:block;font:700 12px/1.5 ui-monospace,monospace;letter-spacing:1px;color:#ccfc60}
 #campaign-room select,#campaign-room input,#campaign-room textarea{width:100%;margin:5px 0 10px}
 #campaign-room input,#campaign-room textarea{cursor:text;font:500 15px/1.45 system-ui;background:#101318;color:white;border:1px solid #62666f}
 #campaign-room textarea{resize:vertical;height:178px}
 #campaign-room .deck{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:22px;padding:18px}
 #campaign-room p{margin:8px 0 14px;color:#dbe0e4}
 #campaign-room img{width:100%;max-height:245px;object-fit:contain;background:#101318;border-radius:8px}
 #campaign-room details{border-top:1px solid #494d55;margin-top:14px;padding-top:10px}
 #campaign-room summary{cursor:pointer;padding:8px 0;font-weight:700}
 #campaign-room output{display:block;color:#ccfc60;margin-top:8px}
 #campaign-room .codes{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:12px 0}
 #campaign-room canvas{width:min(100%,185px);display:block;margin:6px 0}
 #campaign-room [hidden]{display:none!important}
 @media(max-width:680px){#campaign-room .deck{grid-template-columns:1fr;gap:12px;padding:14px}#campaign-room img{max-height:155px}#campaign-room header{padding:8px 14px}}
 #campaign-room .include{display:flex;align-items:center;gap:8px;cursor:pointer}
 #campaign-room .include input{width:22px;height:22px;margin:0}
 #campaign-room details textarea{height:108px}
 #campaign-room details label{margin-top:9px}
 </style>
 <header><h2 id="campaign-heading">Share / Campaigns</h2><button id="campaign-close">Close</button></header>
 <div class="deck"><div>
 <label for="campaign-plan">01 / CAMPAIGN</label><select id="campaign-plan"></select>
 <label for="campaign-channel">02 / CHANNEL</label><select id="campaign-channel"></select>
 <p id="campaign-goal"></p><img id="campaign-picture" hidden>
 <p id="campaign-credit"></p>${originals}<details><summary>Artwork and destination</summary><div id="campaign-source"></div></details>
 </div><div>
 <output role="status" id="campaign-state"></output>
 <section id="campaign-work" hidden>
 <label for="campaign-text">03 / DRAFT</label><p id="campaign-audience"></p>
 ${editing}<textarea id="campaign-text" readonly></textarea>
 <p id="campaign-count"></p>
 <div class="keys"><button class="primary" id="campaign-save">Save draft + alt text</button><button id="campaign-copy">Copy draft</button><button id="campaign-record">Link record ↓</button></div>
 <output role="status" id="campaign-result"></output>
 <details open><summary>Check a link before sharing</summary>
 <p>Compare a link with this channel and artwork revision. This checks the installed archive. Confirm availability and rights in Maestro before posting.</p>
 <label for="campaign-link">PASTE LINK</label><input type="text" id="campaign-link" maxlength="2048" autocomplete="off" spellcheck="false">
 <button id="campaign-check">Check link</button><output id="campaign-match" role="status"></output></details>
 ${extra}<details id="campaign-qr"><summary>QR codes for slides and handouts</summary>
 <p>Keep the white border and scan a test print. The tags identify placement, not who scanned the code.</p>
 <div class="codes" id="campaign-codes"></div><button id="campaign-links">Save both links and revision</button></details>
 </section></div></div>`;
  document.body.append(panel);
  const el = (k) => panel.querySelector("#campaign-" + k);
  const plan = el("plan"),
    channel = el("channel"),
    status = el("state"),
    work = el("work"),
    picture = el("picture");
  for (const p of shareCampaigns) plan.add(new Option(p.title, p.id));
  let version = 0,
    url = "";
  function clear() {
    version++;
    if (url) URL.revokeObjectURL(url);
    url = "";
    picture.hidden = true;
    el("media").hidden = true;
    picture.removeAttribute("src");
    work.hidden = true;
    for (const key of ["source", "codes", "credit", "goal", "result", "match"])
      el(key).replaceChildren();
    el("text").value = el("link").value = "";
    el("qr").open = false;
  }
  function note(box, value) {
    const p = document.createElement("p");
    p.textContent = value;
    box.append(p);
  }
  async function update(reset = false) {
    clear();
    const n = version;
    const active = () => version === n && panel.open;
    status.textContent = "Checking artwork…";
    try {
      const p = shareCampaigns.find((v) => v.id === plan.value);
      if (reset) {
        channel.replaceChildren();
        for (const c of p.placements) channel.add(new Option(c.label, c.id));
      }
      const c = p.placements.find((v) => v.id === channel.value),
        x = items.get(p.artworkId);
      if (!x?.thumb || x.live) throw Error();
      const draft = await campaignDraft(p, c, x);
      if (!draft || draft.record.revision !== x.revision) throw Error();
      const r = await fetch(x.thumb, { cache: "no-store", redirect: "error" });
      if (!r.ok) throw Error();
      const blob = await r.blob();
      if ((await sha(await blob.arrayBuffer())) !== x.thumbHash) throw Error();
      if (!active()) return;
      url = URL.createObjectURL(blob);
      picture.src = url;
      picture.alt = x.alt;
      await picture.decode();
      if (!active()) return;
      picture.hidden = false;
      el("goal").textContent = p.outcome;
      el("credit").textContent = x.title + " · " + x.credit;
      for (const text of [
        x.alt,
        x.assetId,
        "Revision " + x.revision,
        x.sourceUrl,
        p.action + " · " + p.landing.url,
        c.reason,
        c.effort,
      ])
        note(el("source"), text);
      el("audience").textContent = c.audience;
      const result = el("result");
      async function save(name, body, mime, feedback = result) {
        if (!active()) return;
        try {
          await window.saveToHost(
            name,
            body instanceof Blob ? body : new Blob([body], { type: mime }),
          );
          if (active())
            feedback.textContent = "Check Downloads for " + name + ".";
        } catch {
          if (active())
            feedback.textContent =
              "Save failed. Check Downloads and try again.";
        }
      }
      const json = (name, obj) =>
        save(name, JSON.stringify(obj, null, 2), "application/json");
      edit({ el, p, c, x, draft, save, active, edits, notes });
      original({ el, x, active, save, sha });
      el("record").onclick = () =>
        json(p.id + "-" + c.id + "-links.json", draft.record);
      el("copy").onclick = async () => {
        try {
          await navigator.clipboard.writeText(el("text").value);
          if (active()) result.textContent = "Draft copied.";
        } catch {
          if (active()) {
            el("text").focus();
            el("text").select();
            result.textContent = "Use Copy on the selected draft.";
          }
        }
      };
      el("link").oninput = () => el("check").onclick();
      el("check").onclick = () => {
        const input = el("link").value.trim();
        el("match").textContent = !input
          ? ""
          : [draft.record.direct, draft.record.managed].includes(input)
            ? "Exact match for " + c.label + " in this archive."
            : "No match. Check the campaign, channel and revision. Use the link in the draft.";
      };
      const codes = campaignCodes(p, x.revision);
      el("qr").hidden = codes.length !== 2;
      for (const code of codes) {
        const box = document.createElement("div");
        el("codes").append(box);
        const label = document.createElement("strong");
        label.textContent = code.label;
        box.append(label);
        const canvas = document.createElement("canvas"),
          scale = Math.ceil(1200 / code.size);
        canvas.width = canvas.height = scale * code.size;
        canvas.setAttribute("role", "img");
        canvas.setAttribute(
          "aria-label",
          code.label + " QR code for " + p.title,
        );
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);
        ctx.fillStyle = "#111";
        ctx.fill(new Path2D(code.path));
        box.append(canvas);
        const keys = document.createElement("div");
        keys.className = "keys";
        box.append(keys);
        for (const ext of ["svg", "png"]) {
          const b = document.createElement("button");
          b.textContent = ext.toUpperCase();
          b.setAttribute(
            "aria-label",
            "Save " + code.label + " " + b.textContent,
          );
          keys.append(b);
          b.onclick = () =>
            ext === "svg"
              ? save(code.name + ".svg", code.svg, "image/svg+xml")
              : canvas.toBlob((blob) => {
                  if (blob) save(code.name + ".png", blob, "image/png");
                  else if (active())
                    result.textContent = "PNG unavailable. Save SVG instead.";
                });
        }
        note(box, code.link);
      }
      el("links").onclick = () =>
        json(p.id + "-qr-links.json", {
          version: 1,
          campaign: p.id,
          artwork: p.artworkId,
          revision: x.revision,
          destination: p.landing.url,
          placements: codes.map(({ kind, link, name }) => ({
            kind,
            link,
            name,
          })),
        });
      status.textContent = "";
      work.hidden = false;
    } catch {
      if (active()) {
        clear();
        status.textContent =
          "Artwork unavailable or changed. Choose another campaign or reopen Share.";
      }
    }
  }
  let returnFocus = button;
  function show(trigger: HTMLButtonElement) {
    if (panel.open) return;
    returnFocus = trigger;
    panel.showModal();
    panel.scrollTop = 0;
    plan.focus();
    update(true);
  }
  button.onclick = () => show(button);
  // Reuse the installed kit editor, its verified originals and existing edits.
  panel.kitFor = (assetId: string) => {
    const campaign = shareCampaigns.find((p) => p.artworkId === assetId);
    if (!campaign) return null;
    return (trigger: HTMLButtonElement) => {
      if (panel.open) return;
      plan.value = campaign.id;
      show(trigger);
    };
  };
  el("close").onclick = () => panel.close();
  panel.onclose = () => {
    clear();
    (returnFocus.isConnected ? returnFocus : button).focus();
    returnFocus = button;
  };
  plan.onchange = () => update(true);
  channel.onchange = () => update();
}
