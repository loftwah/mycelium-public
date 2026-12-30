import { save } from "./frame.js";
import { tapTempo, labels } from "./timing.mjs";
const $ = (id) => document.getElementById(id);
let revision = 0;
let shots = [],
  index = 0,
  pattern = 0x1111,
  tempo = 120,
  previous,
  ac,
  bus,
  start,
  raf,
  timer,
  next = 0,
  loading = false;
const tell = (s) => ($("message").textContent = s);
const total = () => shots.reduce((n, s) => n + s.seconds, 0);
const mark = (live = false) => {
  revision++;
  if (!live) stop();
  previous = { shots: structuredClone(shots), index, pattern, tempo };
  $("undo").disabled = false;
};
const documentData = () => ({ format: "cut-clock/1", shots, pattern, tempo });
function sample() {
  shots = ["Cue the lights", "Lift the shutter", "Hold on the last train"].map(
    (direction, i) => {
      let c = document.createElement("canvas");
      c.width = 1280;
      c.height = 720;
      let g = c.getContext("2d");
      g.fillStyle = ["#173eda", "#eb5624", "#afed6c"][i];
      g.fillRect(0, 0, 1280, 720);
      g.fillStyle = i === 0 ? "white" : "#101422";
      g.font = "900 350px Helvetica";
      g.fillText("0" + (i + 1), 48, 382);
      for (let k = 0; k < 22; k++) {
        g.beginPath();
        g.arc(990 + i * 40, 370, 20 + k * 25, 0, 7);
        g.lineWidth = 11;
        g.strokeStyle = g.fillStyle;
        g.stroke();
      }
      g.font = "700 44px Helvetica";
      g.fillText(direction, 62, 647);
      return {
        seconds: i + 1,
        direction,
        image: c.toDataURL("image/jpeg", 0.86),
      };
    },
  );
  index = 0;
  pattern = 0x1111;
  tempo = 120;
  render();
}
function render() {
  const s = shots[index];
  $("view").src = s.image;
  $("view").alt = s.direction;
  $("number").textContent = "Shot " + (index + 1) + " / " + shots.length;
  $("direction").value = s.direction;
  $("seconds").value = s.seconds;
  $("bpm").value = tempo;
  $("left").disabled = !index;
  $("right").disabled = index === shots.length - 1;
  $("remove").disabled = shots.length === 1;
  $("strip").replaceChildren(
    ...shots.map((shot, i) => {
      let b = document.createElement("button"),
        img = new Image();
      img.src = shot.image;
      img.alt = "";
      b.ariaPressed = String(i === index);
      b.append(img, i + 1 + " · " + shot.seconds + "s");
      b.onclick = () => {
        stop();
        index = i;
        render();
        $("strip").children[i].focus();
      };
      return b;
    }),
  );
  $("strip").children[index].scrollIntoView({
    block: "nearest",
    inline: "nearest",
  });
  [...$("pads").children].forEach(
    (b, i) => (b.ariaPressed = String(!!(pattern & (1 << i)))),
  );
  $("beats").textContent =
    "Cut points in beats · " +
    shots
      .map(
        (s, i) =>
          +(
            (shots.slice(0, i + 1).reduce((a, b) => a + b.seconds, 0) * tempo) /
            60
          ).toFixed(2),
      )
      .join(" / ");
  display(0);
}
function display(t) {
  $("progress").max = total();
  $("progress").value = t;
  $("clock").value = t.toFixed(2) + " / " + total() + ".00 s";
}
function stop() {
  cancelAnimationFrame(raf);
  clearInterval(timer);
  bus?.disconnect();
  bus = null;
  $("play").textContent = "Play cut";
  document.querySelector(".now")?.classList.remove("now");
}
function schedule() {
  const interval = 15 / tempo;
  while (
    start + next * interval < ac.currentTime + 0.1 &&
    next * interval < total()
  ) {
    const time = start + next * interval,
      i = next++ % 16;
    if (!$("sound").checked || !(pattern & (1 << i)) || time < ac.currentTime)
      continue;
    const voice = ac.createOscillator(),
      env = ac.createGain();
    voice.frequency.value = i === 0 ? 1350 : 860;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.exponentialRampToValueAtTime(0.09, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.052);
    voice.connect(env).connect(bus);
    voice.start(time);
    voice.stop(time + 0.055);
  }
}
function tick() {
  const t = Math.min(total(), Math.max(0, ac.currentTime - start));
  let pos = 0,
    i = 0;
  while (i < shots.length - 1 && t >= (pos += shots[i].seconds)) i++;
  if (i !== index) {
    index = i;
    render();
  }
  display(t);
  document.querySelector(".now")?.classList.remove("now");
  $("pads").children[Math.floor((t * tempo) / 15) % 16].classList.add("now");
  if (t >= total()) {
    stop();
    tell("End of cut.");
    return;
  }
  raf = requestAnimationFrame(tick);
}
$("play").onclick = async () => {
  if (bus) {
    stop();
    return;
  }
  try {
    ac ??= new AudioContext();
    await ac.resume();
    if (ac.state !== "running") throw Error();
    if (bus) return;
    bus = ac.createGain();
    bus.connect(ac.destination);
    index = 0;
    render();
    $("play").textContent = "Stop";
    tell("Playing from the first shot.");
    start = ac.currentTime + 0.07;
    next = 0;
    schedule();
    timer = setInterval(schedule, 25);
    tick();
  } catch {
    stop();
    tell(
      "Audio is paused. Allow audio in this browser and tap Play cut again.",
    );
  }
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
});
for (let i = 0; i < 16; i++) {
  let b = document.createElement("button");
  b.textContent = i + 1;
  b.ariaLabel = "Step " + (i + 1);
  b.onclick = () => {
    mark(true);
    pattern ^= 1 << i;
    b.ariaPressed = String(!!(pattern & (1 << i)));
  };
  $("pads").append(b);
}
for (let i = 1; i <= 30; i++) $("seconds").add(new Option(i + " s", i));
$("seconds").onchange = (e) => {
  mark();
  shots[index].seconds = +e.target.value;
  render();
};
$("bpm").onchange = (e) => {
  if (!e.target.checkValidity() || !e.target.value) {
    e.target.value = tempo;
    return tell("Use a whole tempo from 40 to 240.");
  }
  mark();
  tempo = +e.target.value;
  render();
};
let editing=false;
$("direction").onfocus = () => { editing=false; stop(); };
$("direction").oninput = (e) => {
  if (!editing) mark();
  revision++;
  editing=true;
  $("view").alt = shots[index].direction = e.target.value;
};
for (const [id, delta] of [
  ["left", -1],
  ["right", 1],
])
  $(id).onclick = () => {
    mark();
    shots.splice(index + delta, 0, ...shots.splice(index, 1));
    index += delta;
    render();
  };
$("remove").onclick = () => {
  mark();
  shots.splice(index, 1);
  index = Math.min(index, shots.length - 1);
  render();
};
$("undo").onclick = () => {
  revision++;
  stop();
  ({ shots, index, tempo, pattern } = previous);
  $("undo").disabled = true;
  render();
  tell("Restored the previous edit.");
};
$("reset").onclick = () => {
  mark();
  sample();
  tell("Loaded the example. Undo returns to your last board.");
};
async function picture(file) {
  if (
    file.size > 12000000 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw Error();
  const img = await createImageBitmap(file);
  try {
    if (img.width * img.height > 16000000) throw Error();
    let ratio = Math.min(1, 1280 / Math.max(img.width, img.height)),
      c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * ratio));
    c.height = Math.max(1, Math.round(img.height * ratio));
    let g = c.getContext("2d");
    g.fillStyle = "#181818";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.86);
  } finally {
    img.close();
  }
}
async function importFiles(input) {
  if (loading || !input.files.length) return;
  stop();
  loading = true;
  const expected = revision;
  const stale = () => {
    if (revision === expected) return false;
    tell("Your edit was kept. Choose the files again to import.");
    return true;
  };
  const files = Array.from(input.files);
  input.value = "";
  tell("Checking files…");
  try {
    if (input.id === "images") {
      if (files.length + shots.length > 12) throw Error();
      const extra = [];
      for (const file of files)
        extra.push({ seconds: 2, direction: "", image: await picture(file) });
      if (stale()) return;
      if (shots.length + extra.length > 12) throw Error();
      mark();
      index = shots.length;
      shots.push(...extra);
    } else {
      if (files[0].size > 34000000) throw Error();
      const data = JSON.parse(await files[0].text());
      if (
        !["cut-clock/1", "prints-board/1"].includes(data.format) ||
        !Array.isArray(data.shots) ||
        !data.shots.length ||
        data.shots.length > 12
      )
        throw Error();
      const native = data.format === "cut-clock/1";
      if (
        native &&
        (!Number.isInteger(data.tempo) ||
          data.tempo < 40 ||
          data.tempo > 240 ||
          !Number.isInteger(data.pattern) ||
          data.pattern < 0 ||
          data.pattern > 65535)
      )
        throw Error();
      const incoming = [];
      for (const { seconds, direction, image } of data.shots) {
        if (
          !Number.isInteger(seconds) ||
          seconds < 1 ||
          seconds > 30 ||
          typeof direction !== "string" ||
          direction.length > 2000 ||
          typeof image !== "string" ||
          image.length > 2800000 ||
          !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(image)
        )
          throw Error();
        const img = new Image();
        img.src = image;
        await img.decode();
        if (Math.max(img.width, img.height) > 1280) throw Error();
        incoming.push({ seconds, direction, image });
      }
      if (stale()) return;
      mark();
      shots = incoming;
      index = 0;
      pattern = native ? data.pattern : 0x1111;
      tempo = native ? data.tempo : 120;
    }
    render();
    tell("Ready. Undo restores your previous board.");
  } catch {
    tell(
      "Could not open those files. Use a valid board or add up to 12 JPEG, PNG or WebP stills in total, each under 12 MB and 16 megapixels.",
    );
  } finally {
    loading = false;
  }
}
for (let id of ["images", "open"]) $(id).onchange = () => importFiles($(id));
let taps = [];
$("tap").onclick = () => {
  const { times, bpm } = tapTempo(taps, performance.now());
  taps = times;
  if (!bpm) return tell("Tap again on the next beat.");
  if (bpm !== tempo) {
    mark();
    tempo = bpm;
    render();
  }
  tell(bpm + " BPM · " + taps.length + " taps");
};
$("labels").onclick = () => {
  tell("Import this label track in Audacity. It contains your timings and directions.");
  download(labels(shots), "cut-labels.txt", "text/plain");
};
function write(prints) {
  const bytes = JSON.stringify(
    prints ? { format: "prints-board/1", shots } : documentData(),
  );
  const name = prints ? "prints-board.json" : "cut-clock.json";
  tell(
    prints
      ? "The Prints file includes the stills and timing, without the click pattern."
      : "The board includes your stills, directions, tempo and pattern.",
  );
  download(bytes, name, "application/json");
}
function download(bytes, name, type) {
  if (window.parent !== window) return save(bytes, name, type);
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(new Blob([bytes], { type }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
$("save").onclick = () => write(false);
$("prints").onclick = () => write(true);
sample();
