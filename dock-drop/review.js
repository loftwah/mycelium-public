import { cargo, rig, scenery } from "./art.js";
import { replay } from "./runs.js";

export function reviewPanel({ save, play }) {
  const el = (id) => document.getElementById(id);
  const dialog = el("runs");
  const canvas = el("run-view");
  const ctx = canvas.getContext("2d");
  const slider = el("step");
  const file = el("run-file");
  let selected,
    request = 0,
    last,
    best;

  function draw() {
    const index = Number(slider.value);
    const { before, x, after, seconds } = selected.frames[index];
    const ice = selected.file.settings.layout === "ice";
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    scenery(ctx, 390, 200, selected.file.settings.theme === "polar");
    ctx.save();
    ctx.translate(195, 144);
    for (let i = index - 1; i >= Math.max(index - 3, 0); i--) {
      const load = selected.frames[i].after;
      cargo(ctx, load.x, (index - i) * 28, load.w, i, ice);
    }
    ctx.fillStyle = "#122039";
    ctx.fillRect(before.x - before.w / 2, 0, before.w, 6);
    ctx.fillStyle = "#ffdb52";
    ctx.fillRect(before.x - before.w / 2, 0, before.w, 3);
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    for (const edge of [before.x - before.w / 2, before.x + before.w / 2]) {
      ctx.beginPath();
      ctx.moveTo(edge, 0);
      ctx.lineTo(edge, -80);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    cargo(ctx, x, -54, before.w, index, ice);
    rig(ctx, x, -54, before.w);
    ctx.restore();
    el("prev-step").disabled = index === 0;
    el("next-step").disabled = index === selected.frames.length - 1;
    el("drop-index").textContent =
      "Drop " +
      (index + 1) +
      " of " +
      selected.frames.length +
      " · " +
      seconds.toFixed(3) +
      " s";
    const side = x < before.x ? "left" : "right";
    const cue = after.over
      ? "Missed " + side
      : after.w > before.w
        ? "Perfect repair"
        : after.combo
          ? "Perfect fit"
          : "Trimmed " +
            side +
            " · " +
            Math.max(1, Math.round((100 * after.w) / 168)) +
            "% left";
    el("drop-cue").textContent = cue + " · " + after.points + " pts";
    slider.setAttribute(
      "aria-valuetext",
      el("drop-index").textContent + " · " + cue,
    );
  }

  function select(run) {
    request++;
    selected = run;
    el("review-message").textContent = "";
    el("review-body").hidden = !run;
    el("no-run").hidden = !!run;
    el("last-run").hidden = !last;
    el("best-run").hidden = !best || best === last;
    el("last-run").setAttribute("aria-pressed", String(!!run && run === last));
    el("best-run").setAttribute("aria-pressed", String(!!run && run === best));
    if (!run) return;
    const r = run.result;
    el("run-name").textContent = r.settings.title;
    el("run-score").textContent =
      r.points +
      " pts · " +
      r.height +
      (r.height === 1 ? " load" : " loads") +
      " · " +
      r.perfect +
      " perfect";
    slider.max = String(run.frames.length - 1);
    slider.value = slider.max;
    draw();
  }

  el("prev-step").onclick = () => {
    slider.stepDown();
    draw();
  };
  el("next-step").onclick = () => {
    slider.stepUp();
    draw();
  };
  slider.oninput = draw;
  el("last-run").onclick = () => select(last);
  el("best-run").onclick = () => select(best);
  el("close-runs").onclick = () => dialog.close();
  dialog.onclose = () => {
    request++;
  };
  el("play-run").onclick = () => {
    const settings = selected.file.settings;
    dialog.close();
    play(settings);
  };
  el("save-run").onclick = () => {
    save(
      new Blob([JSON.stringify(selected.file)], { type: "application/json" }),
      "dock-replay.json",
    );
    el("review-message").textContent =
      "Check your downloads for dock-replay.json.";
  };
  el("open-run").onclick = () => file.click();
  file.onchange = async () => {
    const f = file.files[0];
    file.value = "";
    if (!f) return;
    const current = ++request;
    try {
      if (f.size > 131072) throw Error();
      const candidate = replay(JSON.parse(await f.text()));
      if (!dialog.open || request !== current) return;
      select(candidate);
      el("review-message").textContent =
        "Replay opened. Your best stays unchanged.";
    } catch {
      if (dialog.open && request === current)
        el("review-message").textContent =
          "Choose a complete Dock Drop replay up to 128 KiB. Route files open in Remix.";
    }
  };
  return (recent, highest) => {
    last = recent;
    best = highest;
    select(last || best);
    dialog.showModal();
    dialog.scrollTop = 0;
  };
}
