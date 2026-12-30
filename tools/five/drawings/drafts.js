(() => {
  const limit = 20971520;
  let version = null,
    prior = false,
    exists = false,
    pending = false,
    unfinished = null,
    damaged = false;
  async function read(previous) {
    const first = await window.drawingMethod("openDrawing", { previous });
    if (first?.status !== 200 || !first.total) return first;
    const chunks = [first.data];
    for (let index = 1; index < first.total; index++) {
      const next = await window.drawingMethod("openDrawing", {
        previous,
        index,
        version: first.version,
      });
      if (next.status === 422) return { ...first, status: 422, data: null };
      if (
        next.status !== 200 ||
        next.version !== first.version ||
        next.total !== first.total ||
        !next.data
      )
        throw Error(
          "Could not finish opening this draft. Reopen LDraw to try again.",
        );
      chunks.push(next.data);
    }
    return { ...first, data: chunks.join("") };
  }
  async function upload(chunks, tell) {
    const save = (input) => window.drawingMethod("saveDrawing", input);
    // A lost reply can hide a successful write. Never advance the revision
    // on a guess or replay a commit that could rotate the previous draft.
    async function commit(input) {
      try {
        return await save(input);
      } catch (error) {
        const current = await read(false);
        if (current?.status !== 200 || current.version === input.version)
          throw error;
        if (
          current.version !== input.version + 1 ||
          current.data !== chunks.join("") ||
          current.pending
        )
          return { status: 409 };
        return current;
      }
    }
    if (chunks.length === 1) return commit({ version, data: chunks[0] });
    const args = {
      version,
      transfer: crypto.randomUUID(),
      total: chunks.length,
    };
    unfinished = { transfer: args.transfer, total: args.total };
    for (const [index, data] of chunks.entries()) {
      tell(
        "Saving part " +
          (index + 1) +
          " of " +
          chunks.length +
          ". Keep LDraw open.",
      );
      const input = { ...args, action: "part", index, data };
      const result = await save(input).catch(() => save(input));
      if (result.status !== 200) return result;
      if (result.version !== args.version) throw Error();
    }
    return commit({ ...args, action: "commit" });
  }
  // Check native objects in place. Reconstructing them loses arrow metadata.
  async function inspect(scene) {
    const active = new Set(
      scene.elements.filter((e) => !e.isDeleted).map((e) => e.id),
    );
    const images = new Set();
    for (const element of scene.elements) {
      if (element.isDeleted) continue;
      for (const link of [element.startBinding, element.endBinding]) {
        if (link == null) continue;
        if (!active.has(link.elementId) || link.elementId === element.id)
          throw Error(
            "A connector points to a missing shape or itself. Check the original drawing.",
          );
      }
      if (element.type === "image" && element.fileId)
        images.add(element.fileId);
    }
    for (const id of images) {
      const image = new Image();
      try {
        image.src = scene.files[id].dataURL;
        await image.decode();
        if (!image.naturalWidth || !image.naturalHeight) throw Error();
      } catch {
        throw Error(
          "An embedded image could not be read. Check the original drawing.",
        );
      } finally {
        image.removeAttribute("src");
      }
    }
    return scene;
  }
  async function decode(data, validate) {
    const stream = new Blob([
      Uint8Array.from(atob(data), (x) => x.charCodeAt(0)),
    ])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"))
      .getReader();
    const pieces = [];
    let size = 0;
    for (;;) {
      const { done, value } = await stream.read();
      if (done) break;
      if ((size += value.length) > limit) {
        await stream.cancel();
        throw Error();
      }
      pieces.push(value);
    }
    return inspect(validate(await new Blob(pieces).text()));
  }
  async function encode(raw) {
    const blob = new Blob([raw]);
    if (blob.size > limit)
      throw Error("Use Save editable for drawings over 20 MiB.");
    const data = new Uint8Array(
      await new Response(
        blob.stream().pipeThrough(new CompressionStream("gzip")),
      ).arrayBuffer(),
    );
    const chunks = [];
    for (let start = 0; start < data.length; start += 45000)
      chunks.push(
        btoa(String.fromCharCode(...data.subarray(start, start + 45000))),
      );
    return chunks;
  }
  async function start(validate) {
    const state = await read(false);
    if (
      ![200, 422].includes(state?.status) ||
      !Number.isSafeInteger(state.version)
    )
      throw Error(
        "Could not open Oyster drafts. Save editable before leaving.",
      );
    version = state.version;
    prior = state.previous;
    pending = !!state.pending;
    unfinished = state.unfinished ?? null;
    exists = !!state.data || state.status === 422;
    if (!exists)
      throw Error(
        "Save editable for a local file, or choose Draft for a private Oyster copy.",
      );
    try {
      if (state.status === 422) throw Error();
      return {
        scene: await decode(state.data, validate),
        revision: version,
        recovered: false,
      };
    } catch {
      damaged = true;
      if (prior) {
        const backup = await read(true);
        if (backup.status === 200 && backup.version === version && backup.data)
          return {
            scene: await decode(backup.data, validate),
            revision: version,
            recovered: true,
          };
      }
      throw Error(
        "The Oyster draft could not be opened. Keep an editable copy before clearing it.",
      );
    }
  }
  function open(get, validate) {
    if (document.getElementById("drawing-draft")) return;
    const d = document.createElement("dialog");
    d.id = "drawing-draft";
    d.setAttribute("aria-labelledby", "draft-title");
    d.style =
      "max-width:min(90vw,440px);box-sizing:border-box;border-radius:12px;background:#f7f8f8;color:#181a1c;border:1px solid #777;padding:20px;font:16px/1.45 system-ui";
    d.innerHTML =
      '<h2 id="draft-title" style="font-size:24px;margin:0">Private draft</h2><p>Save a copy to your Oyster account, including embedded images. It opens next time you open LDraw. Later edits stay here until you save again.</p><p>Oyster keeps the latest two saves. Each drawing can be up to 20 MiB before compression. For a local file, use Save editable.</p><p role="status" aria-live="polite"></p><div style="display:flex;flex-wrap:wrap;gap:9px"></div>';
    const status = d.querySelector("[role=status]"),
      actions = d.querySelector("div");
    const tell = (text) => (status.textContent = text);
    const button = (title, fn) => {
      const b = document.createElement("button");
      b.textContent = title;
      b.style =
        "background:#222627;color:white;border:0;padding:12px;border-radius:6px;cursor:pointer;font:600 15px system-ui";
      b.onclick = async () => {
        for (const x of actions.children) x.disabled = true;
        try {
          await fn();
        } catch (err) {
          tell(
            err.safe ||
              "Could not confirm the result. Save editable before reloading to check your draft.",
          );
        } finally {
          for (const x of actions.children) x.disabled = false;
        }
      };
      actions.append(b);
    };
    function render(text) {
      actions.replaceChildren();
      tell(
        text ||
          (version === null
            ? "Draft unavailable. Save editable before leaving."
            : exists
              ? "Saved version " + version + "."
              : "No saved draft."),
      );
      if (version !== null && !damaged)
        button("Save to Oyster", async () => {
          let data;
          try {
            const raw = get();
            await inspect(validate(raw));
            data = await encode(raw);
          } catch (err) {
            throw { safe: err.message || "Choose Save editable instead." };
          }
          if (data.length > 1) pending = true;
          let x;
          try {
            x = await upload(data, tell);
          } catch {
            render(
              "Save not confirmed. Keep a local copy and reload LDraw to check the saved version.",
            );
            return;
          }
          if (x.status === 409) return conflict();
          if (x.status !== 200 || x.version !== version + 1) throw Error();
          version = x.version;
          prior = x.previous;
          pending = false;
          unfinished = null;
          exists = true;
          render("Saved version " + version + ". Save again after any edits.");
        });
      if (prior)
        button("Download previous", async () => {
          const x = await read(true);
          if (x.status !== 200 || x.version !== version) return conflict();
          const scene = await decode(x.data, validate);
          await window.saveToHost(
            "previous.excalidraw",
            new Blob([JSON.stringify(scene)], { type: "application/json" }),
          );
          tell("Open the downloaded file to recover the previous save.");
        });
      if (pending && unfinished && version !== null) {
        const target = { action: "discard", version, ...unfinished };
        button("Discard unfinished upload", () => {
          actions.replaceChildren();
          tell(
            "Discard only the unfinished upload? Saved versions and the open canvas will stay as they are.",
          );
          button("Cancel", () => render());
          button("Discard upload", async () => {
            let result;
            try {
              result = await window.drawingMethod("saveDrawing", target);
            } catch {
              const state = await read(false).catch(() => null);
              if (
                state?.status === 200 &&
                state.version === target.version &&
                !state.pending
              )
                result = state;
              else {
                render(
                  "Discard not confirmed. Keep an editable copy before reloading.",
                );
                return;
              }
            }
            if (result.status === 409) return conflict();
            if (result.status !== 200 || result.version !== target.version)
              throw Error();
            pending = false;
            unfinished = null;
            render(
              "Unfinished upload cleared. Saved versions and the canvas are unchanged.",
            );
          });
        });
      }
      if ((exists || pending) && version !== null)
        button("Remove draft", () => {
          actions.replaceChildren();
          tell(
            "Remove both saved versions from Oyster? The open canvas will stay here.",
          );
          button("Cancel", () => render());
          button("Remove both versions", async () => {
            const x = await window.drawingMethod("clearDrawing", { version });
            if (x.status === 409) return conflict();
            if (x.status !== 200 || x.version !== version + 1) throw Error();
            version = x.version;
            prior = exists = damaged = pending = false;
            unfinished = null;
            render("Saved versions removed. Your canvas is unchanged.");
          });
        });
      button("Close", () => d.close());
    }
    function conflict() {
      version = null;
      prior = false;
      render(
        "Another tab changed the draft. Save editable before reloading. Your canvas is unchanged.",
      );
    }
    render(
      pending
        ? "An upload may be unfinished. Discard it separately or save again to replace it."
        : damaged
          ? "Damaged draft. Save editable before removing the saved versions."
          : "",
    );
    document.body.append(d);
    d.oncancel = (e) => {
      if (actions.querySelector("button:disabled")) e.preventDefault();
    };
    d.onclose = () => d.remove();
    d.showModal();
  }
  window.drawingDraft = { start, open, inspect };
})();
