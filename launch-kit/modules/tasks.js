// Keep both editors mounted. Their controls share IDs in the web edition.
import {mountProfile} from "./profile-client.js";
import markup from "../profile.html?raw";
import common from "../style.css?inline";
import cardStyle from "../profile.css?inline";

const files = Object.fromEntries(Object.entries(import.meta.glob("../examples/*.png",
    {eager: true, query: "?url", import: "default"}))
    .map(([file, src]) => [file.split("/").pop(), src]));
const recipes = Object.fromEntries(Object.entries(import.meta.glob("../examples/*.json",
    {eager: true, import: "default"}))
    .map(([file, value]) => [file.split("/").pop().slice(0, -5), value]));
const byId = id => document.getElementById(id);
// Fetch the bundled samples separately so the editor can start on a slow link.
// Retain the bytes for this tab only, even when the host sends no-store.
const pictures = {};
const loads = new Map();
function picture(file) {
    if (!Object.hasOwn(files, file)) return Promise.reject(Error("Unknown artwork."));
    if (!loads.has(file)) {
        loads.set(file, fetch(files[file], {priority: "low"}).then(async response => {
            if (!response.ok) throw Error("Example artwork unavailable.");
            const blob = await response.blob();
            pictures[file] = URL.createObjectURL(blob);
            return blob;
        }).catch(() => {
            loads.delete(file);
            throw Error("Reconnect to load this example. Your current artwork is safe.");
        }));
    }
    return loads.get(file);
}
function prepareExamples() {
    const status = byId("sample-progress");
    status.textContent = "Preparing examples for offline use…";
    Promise.allSettled(Object.keys(files).map(picture)).then(results => {
        const ready = results.every(x => x.status === "fulfilled");
        status.textContent = ready ? "Examples ready offline" : "Some examples need a connection.";
        byId("retry-examples").hidden = ready;
        if (panel.shadowRoot) for (const img of panel.shadowRoot.querySelectorAll("img[data-art]")) {
            if (pictures[img.dataset.art]) img.src = pictures[img.dataset.art];
        }
    });
}
function thumbnail(img, file) {
    img.dataset.art = file;
    img.removeAttribute("src");
    picture(file).then(() => { img.src = pictures[file]; }).catch(() => {});
}
const panel = byId("card-panel");
const workspace = byId("workspace");
const help = byId("guide");
const controls = [...document.querySelectorAll("#task-bar .task-nav button")];
const confirm = byId("replace-card");
let profile, active = controls.find(b => b.getAttribute("aria-pressed") === "true").dataset.mode;
let resume = active;

function mount(example) {
    const root = panel.attachShadow({mode: "open"});
    // Only the bundled first-party editor template can enter this shadow tree.
    const template = document.createElement("template");
    template.innerHTML = markup;
    const editor = template.content.querySelector("#editor");
    editor.querySelector(".task-nav").remove();
    for (const img of editor.querySelectorAll("img[src]"))
        thumbnail(img, img.getAttribute("src").split("/").pop());
    const styles = document.createElement("style");
    styles.textContent = common + cardStyle;
    root.append(styles, editor);
    root.addEventListener("click", event => {
        const example = event.target.closest("[data-example]");
        if (example) return requestExample(example.dataset.example);
        const link = event.target.closest("a[href]");
        if (!link) return;
        const href = link.getAttribute("href");
        if (href === "./help.html") {
            event.preventDefault();
            select("help", true);
        } else if (href.startsWith("#")) {
            event.preventDefault();
            const dest = root.getElementById(href.slice(1));
            if (dest) focusSection(dest);
        }
    });
    return mountProfile(root, thumbnail, picture, recipes, example);
}

function focusSection(node) {
    if (!node.matches("input,button,a,select,textarea")) node.tabIndex = -1;
    node.focus({preventScroll: true});
    node.scrollIntoView({block: "start"});
}
function select(task, jump = false, example) {
    if (task === "help" && active !== "help") resume = active;
    if (active === "profile" && task !== active) profile.clearProjectConsent();
    active = task;
    workspace.hidden = task === "profile" || task === "help";
    panel.hidden = task !== "profile";
    help.hidden = task !== "help";
    if (task === "profile") {
        if (!profile) profile = mount(example);
        else if (example) void profile.loadExample(example);
    }
    for (const b of controls)
        b.setAttribute("aria-pressed", String((b.dataset.mode || b.dataset.task) === task));
    if (jump) {
        const view = !panel.hidden ? panel.shadowRoot : !help.hidden ? help : workspace;
        focusSection(view.querySelector("h1"));
        window.scrollTo(0, 0);
    }
}

function requestExample(id) {
    if (!profile) return select("profile", true, id);
    confirm.returnValue = "keep";
    confirm.addEventListener("close", () => {
        if (confirm.returnValue === "replace") select("profile", true, id);
    }, {once: true});
    confirm.showModal();
}
for (const b of controls) b.addEventListener("click", () => select(b.dataset.mode || b.dataset.task));
for (const link of document.querySelectorAll("[data-card]")) link.onclick = event => {
    event.preventDefault();
    requestExample(link.dataset.card);
};
document.querySelector('a[href="#guide"]').onclick = event => {
    event.preventDefault();
    select("help", true);
};
byId("resume-task").onclick = () => select(resume, true);
document.querySelector(".skip").onclick = event => {
    event.preventDefault();
    select(active, true);
};
byId("retry-examples").onclick = prepareExamples;
// Enable navigation only once a first click can switch editors.
// Example artwork can load independently, including after a retry.
for (const button of controls) button.disabled = false;
prepareExamples();
