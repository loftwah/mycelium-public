import { cardReceipt, openCard, privateProject, } from "./profile-import.js";
import { PRESETS, recipe, validateRecipe, renderProfile, } from "./profile.js";
import { decodeSource } from "./processing.js";
import { zip } from "./archive.js";
import {save as saveWithHost} from "../oyster-frame.js";

export function mountProfile(root, thumbnail, picture, recipes, example) {
const $ = (id) => root.getElementById(id);
const form = $("profile-controls");
let state = recipe(), revision = 0, recipeRead = 0, pendingExample, renderPending = false, canRestoreAfterPick = false, controller = new AbortController(), timer, current, url;
const blobs = {}, comparisonURLs = [];
function report(error) {
    $("status").textContent =
        error instanceof Error
            ? error.message
            : "This card could not be rendered. Your controls and artwork are retained.";
}
function recipeReport(message) {
    $("recipe-status").textContent = message;
    $("recipe").removeAttribute("aria-invalid");
}
function artworkStatus(role, message, invalid = false) {
    $(role).setAttribute("aria-invalid", String(invalid));
    $(`${role}-info`).textContent = message;
    $(`${role}-label`).textContent = blobs[role]
        ? `Replace ${role}`
        : role === "portrait"
            ? "Portrait or avatar"
            : "Banner, cover or illustration";
    $(`remove-${role}`).hidden = !state.assets[role];
}
let instructionRevision = 0;
function controls() {
    instructionRevision++;
    $("instruction-result").textContent = "";
    for (const [key, value] of Object.entries({
        ...state.text,
        ...state.colors,
    })) {
        const field = form.elements.namedItem(key);
        if (field)
            field.value = value;
    }
    for (const role of ["portrait", "banner"])
        for (const [key, value] of Object.entries(state.crops[role]))
            $(`${role}-${key}`).value = String(value);
    for (const b of root.querySelectorAll(".preset"))
        b.setAttribute("aria-pressed", String(b.dataset.preset === state.preset.id));
    const chosen = PRESETS.find((p) => p.id === state.preset.id);
    $("preset-guidance").textContent =
        chosen.instructions + " " + chosen.fallback;
    $("agent-instructions").textContent =
        `Render preset ${chosen.id}@${chosen.version} with launch-kit-profile 1.0.0 and bundled Space Grotesk Latin 20261018. ${chosen.instructions} ${chosen.fallback} Exact public text is composited locally. Source files are excluded from portable recipes; select the matching originals by SHA-256. Inspect the encoded PNG at 300px before deliberate adoption.`;
}
function read() {
    const data = new FormData(form);
    const next = structuredClone(state);
    for (const key of ["name", "handle", "description", "alt"])
        next.text[key] = String(data.get(key) ?? "");
    for (const key of ["background", "ink", "accent"])
        next.colors[key] = String(data.get(key));
    for (const role of ["portrait", "banner"]) {
        const c = next.crops[role];
        for (const key of ["x", "y", "zoom"])
            c[key] = Number($(`${role}-${key}`).value);
        c.fit = $(`${role}-fit`).value;
    }
    state = next;
    return validateRecipe(next);
}
function retireExample() {
    pendingExample?.abort();
    pendingExample = undefined;
}
const projectPanel = $("private-project");
const consent = $("include-originals");
const saveProject = $("save-project");
const projectStatus = $("project-status");
let projectAttempt = 0;
function clearProjectConsent() {
    projectAttempt++;
    consent.checked = false;
    consent.disabled = false;
    saveProject.disabled = true;
    projectStatus.textContent = "";
}
function projectControls(ready) {
    clearProjectConsent();
    const roles = ["portrait", "banner"].filter((role) => current?.recipe.assets[role]);
    projectPanel.hidden =
        !ready || !roles.length || roles.some((role) => !blobs[role]);
    if (projectPanel.hidden)
        projectPanel.open = false;
    $("project-contents").textContent = projectPanel.hidden
        ? ""
        : "This project includes the card ZIP and the original " +
            roles
                .map((role) => role + " (" + current.recipe.assets[role].path + ")")
                .join(" and ") +
            ".";
}
projectPanel.ontoggle = () => {
    if (!projectPanel.open)
        clearProjectConsent();
};
consent.onchange = () => {
    saveProject.disabled = !consent.checked;
    projectStatus.textContent = "";
};
window.addEventListener("pagehide", clearProjectConsent);
saveProject.onclick = async () => {
    if (!current ||
        projectPanel.hidden ||
        !projectPanel.open ||
        !consent.checked ||
        saveProject.disabled)
        return;
    const card = current, attempt = ++projectAttempt;
    consent.checked = false;
    consent.disabled = true;
    saveProject.disabled = true;
    projectStatus.textContent = "Checking the original artwork…";
    try {
        const bytes = await privateProject(cardArchive(card), card.recipe, {
            ...blobs,
        });
        if (attempt !== projectAttempt ||
            current !== card ||
            !projectPanel.open ||
            projectPanel.hidden)
            return;
        await download(bytes, "private-profile.zip", "application/zip", projectStatus);
        if (attempt !== projectAttempt) return;
        projectStatus.textContent =
            "Check your downloads for private-profile.zip. Open it on your other device with Open saved card.";
    }
    catch (error) {
        if (attempt === projectAttempt)
            projectStatus.textContent =
                error instanceof Error
                    ? error.message
                    : "Couldn’t save the project. Your card is still here.";
    }
    finally {
        if (attempt === projectAttempt)
            consent.disabled = false;
    }
};
function setExportsReady(ready) {
    projectControls(ready);
    for (const id of ["download", "export-recipe", "export-profile"])
        $(id).disabled = !ready;
}
function savedDownload(image) {
    const recovery = $("recover");
    recovery.href = URL.createObjectURL(new Blob([image.bytes], { type: "image/png" }));
    recovery.download = image.name;
    if (window.parent !== window) recovery.onclick = event => {
        event.preventDefault();
        void saveWithHost(image.bytes, image.name, "image/png");
    };
    recovery.hidden = false;
}
function clearRecovery() {
    const recovery = $("recover");
    if (recovery.hasAttribute("href"))
        URL.revokeObjectURL(recovery.href);
    recovery.hidden = true;
    recovery.removeAttribute("href");
    recovery.onclick = null;
    showEditActions();
}
function showEditActions() {
    $("card-actions").hidden = false;
    $("export-status").hidden = false;
    $("add-original").hidden = true;
}
function showMissingOriginal() {
    const role = ["portrait", "banner"].find((role) => state.assets[role] && !blobs[role]);
    if (!role) {
        showEditActions();
        return;
    }
    $("card-actions").hidden = true;
    $("export-status").hidden = true;
    const jump = $("add-original");
    jump.href = "#" + role;
    jump.textContent = "Go to " + role + " picker";
    jump.hidden = false;
}
function invalidate() {
    canRestoreAfterPick = false;
    retireExample();
    renderPending = true;
    for (const local of comparisonURLs)
        URL.revokeObjectURL(local);
    comparisonURLs.length = 0;
    $("comparisons").replaceChildren();
    revision++;
    controller.abort();
    controller = new AbortController();
    clearTimeout(timer);
    setExportsReady(false);
    $("cancel").hidden = false;
}
async function preview(next) {
    const replacement = URL.createObjectURL(new Blob([next.asset.bytes], { type: "image/png" }));
    const img = new Image();
    img.src = replacement;
    img.alt = next.recipe.text.alt;
    try {
        await img.decode();
    }
    catch (error) {
        URL.revokeObjectURL(replacement);
        throw error;
    }
    return { img, replacement };
}
function present(next, img, replacement) {
    if (url)
        URL.revokeObjectURL(url);
    url = replacement;
    current = next;
    showEditActions();
    $("preview").replaceChildren(img);
    $("feed").replaceChildren(img.cloneNode());
    $("full").href = replacement;
    $("technical").textContent = JSON.stringify({
        ...next.recipe,
        rendered: {
            name: next.asset.name,
            sha256: next.asset.sha256,
            browser: navigator.userAgent,
        },
    }, null, 2);
    setExportsReady(true);
    $("status").textContent =
        "Rendered locally · actual PNG decoded. Ready to inspect and select.";
}
async function render() {
    if (!$("add-original").hidden)
        showMissingOriginal();
    renderPending = true;
    const mine = revision, signal = controller.signal;
    try {
        const next = await renderProfile(read(), blobs, signal);
        const { img, replacement } = await preview(next);
        if (mine !== revision || signal.aborted) {
            URL.revokeObjectURL(replacement);
            return;
        }
        present(next, img, replacement);
    }
    catch (error) {
        if (mine === revision && !signal.aborted)
            report(error);
    }
    finally {
        if (mine === revision) {
            renderPending = false;
            if (pendingExample === undefined)
                $("cancel").hidden = true;
        }
    }
}
function queue() {
    invalidate();
    $("status").textContent = "Updating this card…";
    timer = setTimeout(() => void render(), 180);
}
function download(bytes, name, type, status = $("export-status")) {
    if (window.parent !== window) {
        status.textContent = "Save requested. Check your downloads.";
        return saveWithHost(bytes, name, type);
    }
    const local = URL.createObjectURL(new Blob([bytes], { type }));
    const a = document.createElement("a");
    a.href = local;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(local), 30_000);
    status.textContent = name.endsWith(".zip")
        ? `Check your downloads for ${name}. Open it here again with your original images.`
        : name === "profile-card.json"
            ? "Check your downloads for profile-card.json. Keep your original images with the recipe."
            : "Check your downloads for the PNG. Nothing has been published.";
}
const encode = (v) => new TextEncoder().encode(JSON.stringify(v, null, 2) + "\n");
for (const role of ["portrait", "banner"]) {
    const details = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = `${role === "portrait" ? "Portrait" : "Banner"} crop`;
    details.append(legend);
    const fit = document.createElement("label");
    fit.textContent = "Fit";
    const select = document.createElement("select");
    select.id = `${role}-fit`;
    for (const value of ["cover", "contain"]) {
        const o = document.createElement("option");
        o.value = value;
        o.textContent = value === "cover" ? "Fill and crop" : "Keep whole image";
        select.append(o);
    }
    fit.append(select);
    details.append(fit);
    for (const [key, label, min, max] of [
        ["x", "Horizontal focal point", 0, 100],
        ["y", "Vertical focal point", 0, 100],
        ["zoom", "Zoom", 100, 300],
    ]) {
        const l = document.createElement("label");
        l.textContent = label;
        const i = document.createElement("input");
        i.type = "range";
        i.id = `${role}-${key}`;
        i.min = String(min);
        i.max = String(max);
        l.append(i);
        details.append(l);
    }
    $("crop-controls").append(details);
    const picker = $(role);
    // The picker validates its own change. Its native input event must not
    // queue a settings render before that change can keep the ready card.
    picker.addEventListener("input", (event) => event.stopPropagation());
    picker.addEventListener("change", async (event) => {
        const el = event.target, file = el.files?.[0];
        el.value = "";
        if (!file)
            return;
        const hadReadyCard = canRestoreAfterPick || !$("download").disabled;
        invalidate();
        canRestoreAfterPick = hadReadyCard;
        const mine = revision;
        const previous = state.assets[role];
        const retained = previous
            ? blobs[role]
                ? `Still using ${previous.path}.`
                : `Choose the original ${role} file, ${previous.path}.`
            : `No ${role} selected.`;
        artworkStatus(role, `Checking ${file.name} on this device…`);
        const interrupted = () => artworkStatus(role, retained);
        const signal = controller.signal;
        signal.addEventListener("abort", interrupted, { once: true });
        try {
            // Decode the actual file before this choice becomes the saved role, so a
            // broken or unsupported image never leaves its digest behind.
            const source = await decodeSource(file, controller.signal);
            try {
                if (mine !== revision)
                    return;
                if (previous && !blobs[role] && previous.sha256 !== source.digest)
                    throw Error(`This file doesn’t match your recipe. Remove the ${role} to use a different image.`);
                canRestoreAfterPick = false;
                blobs[role] = file;
                state.assets[role] = {
                    path: file.name,
                    sha256: source.digest,
                    included: false,
                };
            }
            finally {
                source.bitmap.close();
            }
            signal.removeEventListener("abort", interrupted);
            artworkStatus(role, `${file.name} · ${source.width} × ${source.height} px`);
            if (Object.keys(state.assets).every((key) => blobs[key]))
                recipeReport("");
            await render();
        }
        catch (error) {
            if (mine !== revision)
                return;
            signal.removeEventListener("abort", interrupted);
            const reason = error instanceof Error
                ? error.message
                : "Choose a PNG, JPEG or WebP up to 10 MiB.";
            artworkStatus(role, `${reason} ${retained}`, true);
            canRestoreAfterPick = false;
            if (hadReadyCard) {
                renderPending = false;
                $("cancel").hidden = true;
                setExportsReady(true);
                $("status").textContent =
                    "Your previous card and exports are still ready.";
            }
            else {
                await render();
            }
        }
    });
    $(`remove-${role}`).onclick = () => {
        delete blobs[role];
        delete state.assets[role];
        queue();
        artworkStatus(role, `No ${role} selected.`);
        picker.focus();
    };
}
for (const preset of PRESETS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "preset";
    button.dataset.preset = preset.id;
    const image = document.createElement("img");
    thumbnail(image, `preset-${preset.id}.png`);
    image.alt = "";
    const label = document.createElement("span"), strong = document.createElement("strong"), small = document.createElement("small");
    strong.textContent = preset.name;
    small.textContent = preset.purpose;
    label.append(strong, small);
    button.append(image, label);
    button.title = preset.instructions + " " + preset.fallback;
    button.onclick = () => selectPreset(preset.id);
    $("preset-list").append(button);
}
function withPreset(snapshot, id) {
    const defaults = recipe(id);
    const next = structuredClone(snapshot);
    next.preset = defaults.preset;
    next.colors = defaults.colors;
    // Preserve the full image across treatments. Entering the artwork
    // treatment shows the whole piece, but reselecting it keeps manual crops.
    if (snapshot.preset.id !== id && defaults.crops.banner.fit === "contain")
        next.crops.banner.fit = "contain";
    return next;
}
function selectPreset(id) {
    try {
        read();
    }
    catch { }
    state = withPreset(state, id);
    controls();
    queue();
}
form.addEventListener("input", queue);
form.addEventListener("submit", (e) => e.preventDefault());
$("cancel").onclick = () => {
    if (pendingExample) {
        retireExample();
        $("cancel").hidden = !renderPending;
        $("status").textContent = "Example cancelled.";
        return;
    }
    const restore = canRestoreAfterPick;
    invalidate();
    renderPending = false;
    $("cancel").hidden = true;
    if (restore) {
        setExportsReady(true);
        $("status").textContent = "Your previous card and exports are still ready.";
        return;
    }
    $("status").textContent =
        "Cancelled. Your words and selected artwork are retained. Change a control to render again.";
};
$("download").onclick = () => {
    if (current)
        download(current.asset.bytes, current.asset.name, "image/png");
};
$("export-recipe").onclick = () => {
    if (current)
        download(encode(current.recipe), "profile-card.json", "application/json");
};
$("export-profile").onclick = () => {
    if (!current)
        return;
    saveProfile(current);
};
function cardArchive(card) {
    const { asset, recipe: r } = card;
    return zip(new Map([
        [asset.name, asset.bytes],
        ["profile-card.json", encode(r)],
        ["share-card.json", encode(cardReceipt(r, asset))],
    ]));
}
function saveProfile(card, name = "profile-card.zip", status) {
    download(cardArchive(card), name, "application/zip", status);
}
function restore(next, sources = {}) {
    invalidate();
    clearRecovery();
    state = next;
    $("export-status").textContent =
        "Keep your original images separately. The ZIP contains your settings and finished PNG.";
    delete blobs.portrait;
    delete blobs.banner;
    Object.assign(blobs, sources);
    controls();
    for (const role of ["portrait", "banner"]) {
        const ref = state.assets[role];
        artworkStatus(role, sources[role]
            ? sources[role].name + " · matched original"
            : ref
                ? `Choose the original ${role}: ${ref.path}`
                : `No ${role} selected.`);
    }
}
$("recipe").addEventListener("change", async () => {
    const input = $("recipe"), files = Array.from(input.files ?? []);
    input.value = "";
    if (!files.length)
        return;
    clearProjectConsent();
    if (pendingExample) {
        retireExample();
        $("cancel").hidden = !renderPending;
        $("status").textContent = "Opening a local recipe…";
    }
    const read = ++recipeRead, mine = revision;
    const reading = "Checking your files on this device…";
    recipeReport(reading);
    try {
        const { saved, image, sources, missing, project } = await openCard(files);
        const stale = () => read !== recipeRead || mine !== revision;
        if (stale())
            return;
        if (missing.length) {
            const original = image
                ? await preview({ recipe: saved, asset: image })
                : undefined;
            if (stale()) {
                if (original)
                    URL.revokeObjectURL(original.replacement);
                return;
            }
            restore(saved);
            renderPending = false;
            $("cancel").hidden = true;
            if (url)
                URL.revokeObjectURL(url);
            url = original?.replacement;
            current = undefined;
            $("preview").replaceChildren();
            $("feed").replaceChildren();
            $("technical").textContent = JSON.stringify(saved, null, 2);
            const link = $("full");
            link.removeAttribute("href");
            const message = "Add your original " + missing.join(" and ") + " to edit this card.";
            if (original && image) {
                $("preview").replaceChildren(original.img);
                $("feed").replaceChildren(original.img.cloneNode());
                link.href = original.replacement;
                savedDownload(image);
            }
            showMissingOriginal();
            $("status").textContent =
                (original ? "Saved PNG from your ZIP. " : "") + message;
            recipeReport(image
                ? "ZIP opened. You can download the saved PNG."
                : "Settings loaded. Add the missing artwork below.");
        }
        else {
            const rendered = await renderProfile(saved, sources);
            if (stale())
                return;
            const { img, replacement } = await preview(rendered);
            if (stale()) {
                URL.revokeObjectURL(replacement);
                return;
            }
            restore(saved, sources);
            renderPending = false;
            $("cancel").hidden = true;
            present(rendered, img, replacement);
            if (image)
                savedDownload(image);
            recipeReport(project
                ? "Private project opened. Original artwork matched. Your card is ready to edit."
                : files.length > 1
                    ? "Original artwork matched. Your card is ready to edit."
                    : image
                        ? "Card opened from ZIP."
                        : "Recipe loaded locally.");
        }
    }
    catch (error) {
        if (read === recipeRead && mine === revision) {
            // A refusal sits beside the picker and changes nothing already rendered.
            recipeReport(error instanceof Error
                ? error.message
                : "That recipe could not be read.");
            input.setAttribute("aria-invalid", "true");
        }
    }
    finally {
        if (read === recipeRead &&
            mine !== revision &&
            $("recipe-status").textContent === reading)
            recipeReport("");
    }
});
let comparing = false;
$("compare").onclick = async () => {
    const button = $("compare");
    // One real comparison at a time: a second press while the first is held
    // must not start another render or replace its choices.
    if (comparing)
        return;
    comparing = true;
    // Keep focus and the stable label; aria-disabled communicates the wait.
    button.setAttribute("aria-disabled", "true");
    // The signal is fixed at activation, so a later edit aborts this whole
    // comparison instead of letting its remaining runs use a fresh one.
    const signal = controller.signal;
    try {
        const snapshot = read(), mine = revision;
        button.textContent = "Rendering five treatments…";
        const values = [];
        for (const { id } of PRESETS) {
            signal.throwIfAborted();
            values.push({
                id,
                result: await renderProfile(withPreset(snapshot, id), blobs, signal),
            });
        }
        if (mine !== revision || signal.aborted)
            return;
        for (const u of comparisonURLs)
            URL.revokeObjectURL(u);
        comparisonURLs.length = 0;
        $("comparisons").replaceChildren();
        const sheet = document.createElement("button");
        sheet.className = "secondary";
        sheet.type = "button";
        sheet.textContent = "Save comparison sheet (PNG)";
        const note = document.createElement("p");
        note.className = "small";
        note.setAttribute("role", "status");
        note.textContent =
            "Five cards ready. Save one ZIP to edit later or take the sheet to compare all five.";
        const cards = [];
        const active = () => sheet.isConnected && !signal.aborted;
        sheet.onclick = async () => {
            if (!active() || sheet.disabled)
                return;
            sheet.disabled = true;
            try {
                await Promise.all(cards.map((img) => img.decode()));
                if (!active())
                    return;
                const canvas = document.createElement("canvas");
                canvas.width = 1320;
                canvas.height = cards.length * 744 + 60;
                const c = canvas.getContext("2d");
                if (!c)
                    throw Error();
                c.fillStyle = "#141414";
                c.fillRect(0, 0, canvas.width, canvas.height);
                c.font = 'bold 38px "Space Grotesk",sans-serif';
                cards.forEach((img, i) => {
                    const y = i * 744;
                    c.fillStyle = "#fc5b05";
                    c.fillText("0" + (i + 1), 60, y + 78);
                    c.fillStyle = "white";
                    c.fillText(PRESETS[i].name, 148, y + 78);
                    c.drawImage(img, 60, y + 114);
                });
                const png = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
                if (!png)
                    throw Error();
                const bytes = new Uint8Array(await png.arrayBuffer());
                if (!active())
                    return;
                download(bytes, "profile-comparison.png", "image/png", note);
                note.textContent = "Check your downloads for profile-comparison.png.";
            }
            catch {
                if (active())
                    note.textContent =
                        "Couldn’t make the sheet. Save individual ZIPs instead.";
            }
            finally {
                sheet.disabled = false;
            }
        };
        $("comparisons").append(sheet, note);
        for (const { id, result } of values) {
            const u = URL.createObjectURL(new Blob([result.asset.bytes], { type: "image/png" }));
            comparisonURLs.push(u);
            const b = document.createElement("button");
            b.type = "button";
            b.className = "comparison";
            const img = new Image();
            img.src = u;
            img.alt = result.recipe.text.alt;
            const label = document.createElement("span");
            const treatment = PRESETS.find((p) => p.id === id).name;
            label.textContent = `Choose ${treatment}`;
            b.append(img, label);
            b.onclick = async () => {
                if (signal.aborted || !b.isConnected)
                    return;
                try {
                    await img.decode();
                }
                catch (error) {
                    if (b.isConnected)
                        report(error);
                    return;
                }
                if (signal.aborted || !b.isConnected)
                    return;
                const focused = root.activeElement === b;
                // Transfer the chosen URL before invalidating the other previews.
                comparisonURLs.splice(comparisonURLs.indexOf(u), 1);
                invalidate();
                renderPending = false;
                state = structuredClone(result.recipe);
                controls();
                present(result, img, u);
                $("cancel").hidden = true;
                $("status").textContent =
                    `${treatment} selected. This PNG is ready to download.`;
                // On phones the preview is above the editor, several screens away.
                if (matchMedia("(max-width: 730px)").matches) {
                    const heading = $("preview-title");
                    heading.focus({ preventScroll: true });
                    heading.scrollIntoView({ block: "start" });
                }
                else if (focused)
                    button.focus();
            };
            cards.push(img);
            const save = document.createElement("button");
            save.className = "secondary";
            save.type = "button";
            save.textContent = `Save ${treatment} ZIP`;
            const receipt = document.createElement("p");
            receipt.className = "small";
            receipt.setAttribute("role", "status");
            receipt.hidden = true;
            save.onclick = () => {
                if (!active())
                    return;
                receipt.hidden = false;
                try {
                    saveProfile(result, "profile-" + id + ".zip", receipt);
                }
                catch {
                    receipt.textContent =
                        "Couldn’t package this card. Choose it to download its PNG.";
                }
                receipt.scrollIntoView({ block: "nearest" });
            };
            $("comparisons").append(b, save, receipt);
        }
    }
    catch (error) {
        if (!signal.aborted)
            report(error);
    }
    finally {
        comparing = false;
        button.removeAttribute("aria-disabled");
        button.textContent = "Compare five treatments";
    }
};
const EXAMPLES = new Set([
    "river-typography",
    "night-signal-music",
    "field-notes-editorial",
    "night-signal-artwork",
    "tide-pool-limpet",
    "tide-pool-satin",
]);
async function loadExample(id) {
    if (!EXAMPLES.has(id))
        return;
    retireExample();
    recipeRead++;
    recipeReport("");
    const example = new AbortController(), { signal } = example;
    // Fetch, validate and render this example as a candidate without touching
    // the ready card or its controls. A refusal changes nothing usable.
    clearProjectConsent();
    pendingExample = example;
    $("cancel").hidden = false;
    $("status").textContent = current
        ? "Opening the fictional example… Your card and exports stay ready."
        : "Preparing your first card…";
    let candidateURL;
    try {
        const next = validateRecipe(structuredClone(recipes[id])), selected = {};
        for (const role of ["portrait", "banner"]) {
            const path = next.assets[role]?.path;
            if (!path) continue;
            selected[role] = await picture(path);
        }
        if (signal.aborted)
            return;
        // Rendering checks the fetched artwork digests and decodes the actual PNG
        // before this example may replace the current choices.
        const rendered = await renderProfile(next, selected, signal);
        const { img, replacement } = await preview(rendered);
        candidateURL = replacement;
        if (signal.aborted)
            return;
        pendingExample = undefined;
        invalidate();
        renderPending = false;
        clearRecovery();
        state = rendered.recipe;
        delete blobs.portrait;
        delete blobs.banner;
        Object.assign(blobs, selected);
        controls();
        for (const role of ["portrait", "banner"])
            artworkStatus(role, state.assets[role]
                ? `Fictional example · ${state.assets[role].path}`
                : `No ${role} selected.`);
        present(rendered, img, replacement);
        candidateURL = undefined;
        $("cancel").hidden = true;
        if (!root.host.hidden) window.scrollTo({
            top: 0,
            behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
                ? "instant"
                : "smooth",
        });
    }
    catch (error) {
        if (!signal.aborted)
            report(error);
    }
    finally {
        if (candidateURL)
            URL.revokeObjectURL(candidateURL);
        if (pendingExample === example) {
            pendingExample = undefined;
            if (!renderPending)
                $("cancel").hidden = true;
        }
    }
}
$("copy-instructions").onclick = async () => {
    const attempt = ++instructionRevision;
    const text = $("agent-instructions");
    const status = $("instruction-result");
    status.textContent = "";
    try {
        await navigator.clipboard.writeText(text.textContent ?? "");
        if (attempt === instructionRevision)
            status.textContent = "Instructions copied.";
    }
    catch {
        if (attempt !== instructionRevision)
            return;
        text.focus();
        const selection = window.getSelection();
        selection?.selectAllChildren(text);
        status.textContent =
            selection && selection.toString() === text.textContent
                ? "Copy the selected instructions."
                : "Select the instructions below and copy them.";
    }
};

window.addEventListener("pagehide", () => {
    retireExample();
    clearRecovery();
    controller.abort();
    if (url)
        URL.revokeObjectURL(url);
    for (const u of comparisonURLs)
        URL.revokeObjectURL(u);
});
controls();
for (const role of ["portrait", "banner"])
    artworkStatus(role, `No ${role} selected.`);
if (example) void loadExample(example);
else void render();
return {loadExample, clearProjectConsent};
}
