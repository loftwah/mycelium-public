// Inject inside start(), after the archive digest and wall controls are ready.
(() => {
  if (
    stage !== "production" ||
    typeof window.makeMaestroBoard !== "function" ||
    typeof window.parseMaestroLink !== "function"
  )
    return;
  const launcher = node(nav.querySelector(".station"), "button", "Board");
  launcher.id = "open-board";
  launcher.type = "button";
  launcher.setAttribute("aria-haspopup", "dialog");
  const panel = node(document.body, "dialog");
  panel.className = "proof";
  panel.id = "maestro-board";
  panel.setAttribute("aria-labelledby", "board-title");
  panel.innerHTML = `
 <div class="bd-top">
 <h2 id="board-title">Artwork board</h2><span id="board-count"></span><button id="board-close">Close</button>
 </div>
 <p>Choose 1–4 archive picks. Live uploads stay in Oyster. These credits come from the local archive. Check permissions before sharing.</p>
 <div class="bd-keys"><button id="board-picks">Use shortlist</button><button id="board-undo">Undo</button></div>
 <output role="status" id="board-message"></output>
 <ol id="board-list" aria-label="Board order"></ol>
 <div id="board-compare" hidden>
 <div class="bd-keys"><label for="board-split">Compare artwork</label><button id="board-mode" aria-pressed="true">Side by side</button></div>
 <div id="board-pair"><label>Left<select id="board-left"></select></label><label>Right<select id="board-right"></select></label></div>
 <output id="board-loading" role="status"></output>
 <div id="board-view"></div>
 <div class="bd-scale"><span id="board-a">01</span><input type="range" min="0" max="100" value="50" id="board-split"><span id="board-b">02</span></div>
 </div>
 <div id="board-export">
 <label for="board-url">Public board link</label>
 <div class="bd-keys"><input id="board-url" readonly><button id="board-copy">Copy link</button></div>
 <p id="board-hint">Save two to four picks, then open the file in Spin.</p>
 <div class="bd-keys"><button id="board-wheel" aria-describedby="board-hint">Save for wheel</button><button id="board-slots" aria-describedby="board-hint">Save for slots</button></div>
 </div>
 <div class="bd-import">
 <label for="board-link">Open a Maestro board</label>
 <div class="bd-keys"><input id="board-link" type="url" placeholder="Paste board link" maxlength="2048" autocomplete="off" spellcheck="false"><button id="board-review">Review link</button></div>
 <div id="board-preview" hidden><p>Check the order and credits before replacing this board. Your shortlist stays the same.</p><ol></ol>
 <button id="board-apply">Replace board</button></div>
 </div>`;
  node(
    document.head,
    "style",
    `
 #open-board{background:#c5ff47}
 #maestro-board{width:min(94vw,720px);padding:0 clamp(10px,2.5vw,20px) 18px;overflow-wrap:anywhere;scroll-padding-top:80px;background:#202327;color:#f5f7f8;font:500 15px/1.4 system-ui;color-scheme:dark}
 #maestro-board *{box-sizing:border-box}
 #maestro-board .bd-top,#maestro-board .bd-keys,#maestro-board .bd-scale{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
 #maestro-board .bd-top{position:sticky;top:0;background:#202327;z-index:2;padding:10px 0;border-bottom:1px solid #63666b}
 #maestro-board h2{font-size:clamp(17px,4vw,23px);margin:0 auto 0 0}
 #maestro-board p{font:500 14px/1.45 system-ui;color:#dce0e8}
 #maestro-board label{display:block;font-weight:700;margin:0 0 7px;color:inherit}
 #maestro-board button{min-width:44px}
 #maestro-board :disabled{opacity:.52}
 #maestro-board button:enabled:hover{box-shadow:inset 0 -4px #0004}
 #maestro-board #board-wheel,#maestro-board #board-slots,#maestro-board #board-apply{background:#ff9866}
 #maestro-board #board-copy{background:#c5ff47}
 #maestro-board #board-message{color:#d1ff75}
 #maestro-board #board-message:empty{margin:0}
 #maestro-board input:not([type=range]){background:#101316;border:1px solid #767e89;border-radius:6px;padding:8px;flex:1 1 190px;min-width:0;width:100%;font:16px/1.4 system-ui;color:white;min-height:44px}
 #board-list{display:grid;gap:6px;padding:0;margin:10px 0;list-style:none}
 #board-list li{display:grid;grid-template-columns:46px 1fr;align-items:center;gap:8px;background:#111417;border-radius:8px;padding:9px}
 #board-list li>div{min-width:0}
 #board-list .bd-keys{grid-column:1/-1;justify-content:flex-end}
 #board-list small,#board-preview small{display:block;margin-top:3px;color:#c4cad1;font:500 14px/1.4 system-ui}
 #board-list .bd-index,#board-count,.bd-scale span{color:#c5ff47;font:700 16px ui-monospace,monospace}
 #board-list .bd-index{font-size:22px;text-align:center}
 #board-list [data-remove]{background:#343b41;color:#fff}
 #board-export,.bd-import,#board-compare{margin-top:14px;padding-top:12px;border-top:1px solid #63666b}
 #board-preview ol{padding-left:24px}
 #board-preview li{margin:9px 0}
 #board-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:10px}
 #board-pair select{display:block;max-width:100%;width:100%;font:500 16px system-ui;color:white;background:#101316;border:1px solid #767e89;border-radius:6px;padding:6px;min-height:44px;margin-top:4px}
 #board-pair label{min-width:0}
 #board-view{touch-action:pan-y;cursor:ew-resize;user-select:none}
 #board-view img{pointer-events:none}
 #board-view.both{display:flex;flex-direction:row-reverse;gap:2px;cursor:default}
 #board-view.both img,#board-view.both img:last-child{position:static;clip-path:none;width:calc(50% - 1px)}
 #board-view.both::after,#board-view.both+.bd-scale{display:none}
 #board-compare #board-loading:empty{display:none}
 @media(max-width:520px){#board-pair{grid-template-columns:minmax(0,1fr)}}
 #board-view{position:relative;height:min(34vh,300px);overflow:hidden;border-radius:8px;--split:50%;background:repeating-linear-gradient(45deg,#101215,#101215 2px,#15181c 2px,#15181c 6px)}
 #board-view img{position:absolute;inset:0;width:100%;height:100%;max-height:none;object-fit:contain;background:#111417}
 #board-view img:last-child{clip-path:inset(0 calc(100% - var(--split)) 0 0)}
 #board-view::after{content:'';position:absolute;inset:0 auto 0 var(--split);width:2px;background:#c5ff47;box-shadow:0 0 2px #15171d}
 #board-split{flex:1;min-width:0;cursor:ew-resize;accent-color:#c5ff47;height:44px}
 @media(min-width:670px){#board-list li{grid-template-columns:46px 1fr auto}#board-list .bd-keys{grid-column:auto}}
 `,
  );
  const get = (id) => panel.querySelector("#board-" + id);
  const say = (text, target = "picks") => {
    const anchor = get(target).parentElement;
    const message = get("message");
    if (anchor.nextElementSibling !== message) anchor.after(message);
    message.textContent = text;
    if (target !== "picks" && text)
      message.scrollIntoView({ block: "nearest" });
  };
  let ids = [],
    past = [],
    candidate = null,
    working = false,
    generation = 0;
  const previews = new Set();
  function check(list, slots = false) {
    if (
      !Array.isArray(list) ||
      list.length < 1 ||
      list.length > 4 ||
      new Set(list).size !== list.length
    )
      throw Error();
    for (const id of list) {
      const x = items.get(id);
      if (
        !x ||
        x.live ||
        x.hiddenFromGallery ||
        x.assetId !== id ||
        typeof id !== "string" ||
        !/^[a-z0-9][a-z0-9-]{0,127}$/.test(id) ||
        id.startsWith("live-")
      )
        throw Error();
      if (
        ![x.alt, x.credit, x.title].every(
          (v) => typeof v === "string" && v.trim(),
        ) ||
        ![x.revision, x.record].every((v) => /^[0-9a-f]{64}$/.test(v))
      )
        throw Error();
    }
    const result = window.makeMaestroBoard([...list], slots);
    const expected =
      "https://composer.loftwah.com/share?" +
      new URLSearchParams({ board: list.join(",") });
    if (
      result.url !== expected ||
      result.slots !== slots ||
      result.pieces.length !== list.length ||
      !result.file
    )
      throw Error();
    for (const [i, id] of list.entries()) {
      const p = result.pieces[i];
      if (
        p.id !== id ||
        !["title", "credit", "alt", "revision", "record"].every(
          (field) => p[field] === items.get(id)[field],
        )
      )
        throw Error();
    }
    return result;
  }
  function cleanup() {
    generation++;
    get("compare").hidden = true;
    get("view").replaceChildren();
    for (const url of previews) URL.revokeObjectURL(url);
    previews.clear();
  }
  const view = get("view"),
    left = get("left"),
    right = get("right"),
    slider = get("split");
  const number = (side) => String(side.selectedIndex + 1).padStart(2, "0");
  const mode = get("mode");
  mode.onclick = () => {
    const both = view.classList.toggle("both");
    mode.textContent = both ? "Compare" : "Side by side";
    mode.setAttribute("aria-pressed", String(!both));
    if (!both) slider.focus();
  };
  function move(e) {
    if (view.classList.contains("both") || !view.childElementCount) return;
    const rect = view.getBoundingClientRect();
    slider.value = String((100 * (e.clientX - rect.left)) / rect.width);
    split();
  }
  view.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || view.classList.contains("both"))
      return;
    view.setPointerCapture(e.pointerId);
    move(e);
  };
  view.onpointermove = (e) => {
    if (view.hasPointerCapture(e.pointerId)) move(e);
  };
  function pair(pieces) {
    for (const [i, side] of [left, right].entries()) {
      side.replaceChildren(
        ...pieces.map(
          (p, j) =>
            new Option(String(j + 1).padStart(2, "0") + "  " + p.title, p.id),
        ),
      );
      side.selectedIndex = i;
      side.onchange = () => {
        const other = side === left ? right : left;
        if (side.value === other.value) other.value = side.dataset.last;
        refresh();
      };
    }
    function refresh() {
      cleanup();
      get("compare").hidden = false;
      left.dataset.last = left.value;
      right.dataset.last = right.value;
      get("a").textContent = number(left);
      get("b").textContent = number(right);
      get("loading").textContent = "Loading previews…";
      slider.disabled = true;
      compare(pieces[left.selectedIndex], pieces[right.selectedIndex]);
    }
    refresh();
  }
  function split() {
    const n = get("split").valueAsNumber;
    get("view").style.setProperty("--split", n + "%");
    get("split").setAttribute(
      "aria-valuetext",
      left.selectedOptions[0].text +
        " " +
        n +
        "%, " +
        right.selectedOptions[0].text +
        " " +
        (100 - n) +
        "%",
    );
  }
  get("split").oninput = split;
  async function compare(first, second) {
    const ticket = generation;
    async function image(piece) {
      const x = items.get(piece.id);
      const src = x.thumb || x.full;
      if (!src || !/^\.\/[a-zA-Z0-9_./-]+$/.test(src) || src.includes(".."))
        throw Error();
      const response = await fetch(src, {
        cache: "no-store",
        redirect: "error",
      });
      if (!response.ok) throw Error();
      const blob = await response.blob();
      if (
        (await sha(await blob.arrayBuffer())) !==
        (x.thumb ? x.thumbHash : x.original?.sha256)
      )
        throw Error();
      return blob;
    }
    try {
      const blobs = await Promise.all([image(first), image(second)]);
      if (ticket !== generation || !panel.open) return;
      const imgs = blobs.map((blob, i) => {
        const img = new Image();
        img.alt = number(i ? right : left) + " · " + (i ? second : first).alt;
        img.src = URL.createObjectURL(blob);
        previews.add(img.src);
        return img;
      });
      await Promise.all(imgs.map((img) => img.decode()));
      if (ticket !== generation || !panel.open) return;
      get("view").replaceChildren(imgs[1], imgs[0]);
      get("loading").textContent = "";
      slider.disabled = false;
      get("split").value = "50";
      split();
      get("compare").hidden = false;
    } catch {
      if (ticket === generation) {
        cleanup();
        get("compare").hidden = false;
        get("loading").textContent =
          "Preview unavailable. Select two artworks with local images.";
      }
    }
  }
  function dismiss() {
    candidate = null;
    get("preview").hidden = true;
    get("preview").querySelector("ol").replaceChildren();
  }
  function describe(el, p) {
    node(el, "strong", p.title);
    node(el, "small", p.credit);
  }
  function draw() {
    cleanup();
    dismiss();
    const list = get("list");
    list.replaceChildren();
    get("count").textContent = ids.length + " / 4";
    launcher.textContent = ids.length ? "Board (" + ids.length + ")" : "Board";
    get("undo").disabled = !past.length;
    get("export").hidden = true;
    get("url").value = "";
    if (!ids.length) return;
    let info;
    try {
      info = check(ids);
    } catch {
      say(
        "This board no longer matches the archive. Choose another shortlist.",
      );
      return;
    }
    info.pieces.forEach((piece, i) => {
      const row = node(list, "li");
      row.dataset.piece = piece.id;
      const number = node(row, "span", "0" + (i + 1));
      number.className = "bd-index";
      describe(node(row, "div"), piece);
      const keys = node(row, "div");
      keys.className = "bd-keys";
      function control(key, text, label, step, disabled) {
        const btn = node(keys, "button", text);
        btn.dataset[key] = "";
        btn.disabled = disabled;
        btn.setAttribute("aria-label", label + " " + piece.title);
        btn.onclick = () => {
          const next = ids.slice();
          next.splice(i, 1);
          if (step) next.splice(i + step, 0, piece.id);
          if (
            change(
              next,
              step
                ? "Moved to position " + (i + step + 1) + "."
                : "Removed " + piece.title + ".",
            )
          ) {
            const row =
              list.children[step ? i + step : Math.min(i, next.length - 1)];
            const focus =
              row?.querySelector("[data-" + key + "]:enabled") ||
              row?.querySelector("button:enabled") ||
              get("undo");
            focus.focus();
          }
        };
      }
      control("up", "↑", "Move earlier", -1, i === 0);
      control("down", "↓", "Move later", 1, i === ids.length - 1);
      control("remove", "Remove", "Remove", 0, false);
    });
    get("url").value = info.url;
    get("export").hidden = false;
    get("wheel").disabled = get("slots").disabled = ids.length < 2;
    get("hint").textContent =
      ids.length < 2
        ? "Spin needs at least two picks."
        : "Save this order as a file, then open it in Spin.";
    if (ids.length > 1) pair(info.pieces);
  }
  function change(next, text) {
    if (working) return false;
    if (next.length)
      try {
        check(next);
      } catch {
        say(
          "Use 1–4 complete archive picks. Remove any live uploads from the shortlist first.",
        );
        return false;
      }
    if (ids.join(",") !== next.join(",")) {
      past.push(ids);
      if (past.length > 24) past.shift();
    }
    ids = next;
    draw();
    say(text);
    return true;
  }
  function picks() {
    if (!selected.size || selected.size > 4) {
      say("Shortlist 1–4 archive picks, then choose Use shortlist.");
      return;
    }
    change([...selected], "Board updated. Your shortlist stays the same.");
  }
  launcher.onclick = () => {
    if (panel.open || working) return;
    panel.showModal();
    panel.scrollTop = 0;
    say("");
    draw();
    if (!ids.length && selected.size && !past.length) picks();
  };
  get("picks").onclick = picks;
  get("undo").onclick = () => {
    if (!working && past.length) {
      ids = past.pop();
      draw();
      say("Previous order restored.");
      if (get("undo").disabled) get("picks").focus();
    }
  };
  get("close").onclick = () => panel.close();
  panel.onclose = () => {
    cleanup();
    dismiss();
    get("link").value = "";
  };
  get("link").oninput = () => {
    dismiss();
    if (get("message").closest(".bd-import")) say("");
  };
  get("review").onclick = () => {
    dismiss();
    try {
      const raw = get("link").value.trim();
      const parsed = window.parseMaestroLink(raw);
      const info = check(parsed.pieces.map((p) => p.id));
      if (raw !== info.url || parsed.url !== info.url) throw Error();
      candidate = info;
      for (const p of info.pieces)
        describe(node(get("preview").querySelector("ol"), "li"), p);
      get("preview").hidden = false;
      say("Review the incoming board below.", "review");
      get("apply").focus();
    } catch {
      say(
        "Paste the complete public Maestro board link. Only archive picks can open here.",
        "review",
      );
    }
  };
  get("apply").onclick = () => {
    if (!candidate || get("link").value.trim() !== candidate.url) {
      dismiss();
      return;
    }
    if (
      change(
        candidate.pieces.map((p) => p.id),
        "Opened the board. Your shortlist stays the same.",
      )
    ) {
      get("link").value = "";
      get("undo").disabled ? get("picks").focus() : get("undo").focus();
    }
  };
  async function send(mode) {
    if (working) return;
    let result;
    try {
      if (mode !== "copy" && ids.length < 2) throw Error();
      result = check(ids, mode === "slots");
    } catch {
      say("Check the order and archive picks before trying again.", mode);
      return;
    }
    working = true;
    const buttons = [...panel.querySelectorAll("button:enabled")].filter(
      (b) => b !== get("close"),
    );
    for (const b of buttons) b.disabled = true;
    const ticket = generation;
    try {
      if (mode === "copy") await navigator.clipboard.writeText(result.url);
      else
        await window.saveToHost(
          "maestro-board-" + mode + ".json",
          new Blob([JSON.stringify(result.file)], { type: "application/json" }),
        );
      if (panel.open && ticket === generation)
        say(
          mode === "copy"
            ? "Board link copied."
            : "Check Downloads for the " + mode + " file. Open it in Spin.",
          mode,
        );
    } catch {
      if (panel.open && ticket === generation) {
        if (mode === "copy") {
          get("url").focus();
          get("url").select();
          say("Copy the selected link from the field.", mode);
        } else say("File could not be saved. Try again.", mode);
      }
    } finally {
      working = false;
      for (const b of buttons) b.disabled = false;
    }
  }
  for (const key of ["wheel", "slots", "copy"])
    get(key).onclick = () => send(key);
})();
