import { destinations } from "./destinations.ts";
import {
  artworkPostText,
  artworkPostBrief,
  artworkBlueskyDraft,
} from "../../share/src/lib/share-artwork-post.ts";
import objects from "./objects.json";
import originalDigests from "./originals.json";

async function originalMatches(x, bytes) {
  return fileMatches(
    x.original.url,
    bytes,
    x.original.sha256 ?? originalDigests[x.assetId],
    objects[x.assetId],
  );
}
async function fileMatches(url, bytes, expected, ref) {
  if (expected) return (await sha256Hex(bytes)) === expected;
  const suffix = new URL(url).pathname.match(/-([0-9a-f]{16})\.\w+$/);
  if (suffix) return (await sha256Hex(bytes)).startsWith(suffix[1]);

  if (!ref || ref[0] !== bytes.length) return false;
  return (await gitObject(bytes)) === ref[1];
}
async function gitObject(bytes) {
  const header = new TextEncoder().encode("blob " + bytes.length + "\0");
  const object = new Uint8Array(header.length + bytes.length);
  object.set(header);
  object.set(bytes, header.length);
  const digest = await crypto.subtle.digest("SHA-1", object);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

function mountKit(piece, x, canonical, signal) {
  const routes = destinations(x, canonical);
  if (!routes) return;
  const download = (file) =>
    "https://composer.loftwah.com/api/share-artwork-download?" +
    new URLSearchParams({
      id: x.assetId,
      file: String(file),
      revision: x.revision,
    });
  const post = artworkPostText(x, canonical);
  const postTextFile = post + "\n\nImage alt text\n\n" + x.alt;
  const brief = artworkPostBrief(x, canonical, download(0), x.revision);
  const bluesky = artworkBlueskyDraft(x);
  const section = document.createElement("details");
  piece.querySelector("details").before(section);
  section.innerHTML = `
    <summary>Original files and post kit</summary>
    <div class="piece-actions" data-files></div>
    <p>Maestro checks the current revision when you download a file. The post kit uses this catalogue snapshot.</p>
    <div class="piece-actions" data-kit-actions>
      <button type="button" data-gallery-copy-post hidden>Copy full post brief</button>
    </div>
    <p role="status" data-gallery-post-status></p>
    <textarea data-gallery-post-field aria-label="Post text to copy manually" rows="6" readonly hidden></textarea>
    <p role="status" data-kit-status></p>`;
  section.querySelector("textarea").value = post;
  const files = section.querySelector("[data-files]");
  const actions = section.querySelector("[data-kit-actions]");
  const status = section.querySelector("[data-kit-status]");
  function link(label, href, target = files) {
    const a = node(target, "a", label);
    Object.assign(a, { href, target: "_blank", rel: "noopener noreferrer" });
  }
  const formats = [
    ...new Map([x.original, ...x.formats].map((f) => [f.url, f])).values(),
  ];
  formats.forEach((format, i) =>
    link(i ? "Download " + format.label : "Download original", download(i)),
  );
  link("Open artwork in Maestro", canonical);
  const quick = piece.querySelector(".piece-actions");
  link("Find similar", routes.related, quick);
  link("Preview posts", routes.posts, quick);
  link("Inspect link preview", routes.inspector, quick);
  if (routes.calendar) {
    link("Prepare in Share Calendar (invited access)", routes.calendar, quick);
    const openKit = document.getElementById("campaign-room")?.kitFor(x.assetId);
    if (openKit) {
      const launch = node(quick, "button", "Open campaign kit");
      launch.type = "button";
      launch.setAttribute("aria-haspopup", "dialog");
      launch.onclick = () => openKit(launch);
    }
  }
  function action(label, key, make, group = actions, report = status) {
    const b = node(group, "button", label);
    b.type = "button";
    b.dataset[key] = "";
    b.onclick = async () => {
      b.disabled = true;
      report.textContent = "Preparing download…";
      try {
        const [name, blob] = await make();
        if (signal.aborted) return;
        await window.saveToHost(name, blob);
        report.textContent = "Download requested for " + name + ".";
      } catch (e) {
        if (!signal.aborted)
          report.textContent =
            e instanceof KitProblem
              ? e.message
              : "Could not prepare the download. Try again or open the artwork in Maestro.";
      } finally {
        b.disabled = false;
      }
    };
    return b;
  }
  class KitProblem extends Error {}
  let installed = x.full || x.archiveFile;
  const storedId = "original/" + x.assetId;
  const extension = new URL(x.original.url).pathname
    .split(".")
    .pop()
    .toLowerCase();
  async function storedOriginal() {
    const blob = await restoredPreview(storedId, signal);
    if (
      !blob ||
      !(await originalMatches(x, new Uint8Array(await blob.arrayBuffer())))
    )
      throw new KitProblem(
        "Couldn’t verify this original. Try again or download it from Maestro.",
      );
    return blob.slice(
      0,
      blob.size,
      extension === "jpg" ? "image/jpeg" : "image/" + extension,
    );
  }
  let selected;
  const kit = action("Post kit (ZIP)", "kit", async () => {
    let blob = selected;
    if (!blob && x.full && !x.archiveFile) {
      const res = await fetch(x.full, {
        cache: "no-store",
        redirect: "error",
        signal,
      });
      if (!res.ok) throw Error();
      blob = await res.blob();
    }
    if (!blob && x.archiveFile)
      blob = await window.readInstalledArtwork(x, signal);
    if (!blob && installed) blob = await storedOriginal();
    if (!blob || !blob.size || blob.size > 7 * 1024 * 1024)
      throw new KitProblem("Choose an original file up to 7 MiB.");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (!(await originalMatches(x, bytes)))
      throw new KitProblem(
        "This file does not match the original. Check the artwork and revision.",
      );
    const result = await buildArtworkPackage({
      assetId: x.assetId,
      revision: x.revision,
      title: x.title,
      credit: x.credit,
      sourceUrl: x.sourceUrl,
      canonical,
      extension,
      postTextFile,
      alt: x.alt,
      bytes,
    });
    return [
      result.name,
      new Blob([result.archive], { type: "application/zip" }),
    ];
  });
  kit.disabled = !installed;
  const textFile = () => [
    x.assetId + "-post-text.txt",
    new Blob([postTextFile], { type: "text/plain;charset=utf-8" }),
  ];
  const briefFile = () => [
    x.assetId + "-post-brief.json",
    new Blob([JSON.stringify(brief, null, 2)], { type: "application/json" }),
  ];
  action("Save post text", "postText", textFile);
  action("Save post brief", "postJson", briefFile);
  // The original Studio contract carries a reference only. The user chooses
  // whether to load the public file in Studio.
  const tools = new URL("https://media.loftwah.com/tools/images");
  tools.hash = new URLSearchParams({
    "composer-artwork": x.assetId,
    revision: x.revision,
  }).toString();
  const sizes = new URL(tools);
  sizes.searchParams.set("task", "social-sizes");
  const studio = document.createElement("details");
  section.after(studio);
  node(studio, "summary", "Use in Media Studio");
  const targets = node(studio, "div");
  targets.className = "piece-actions";
  link("Make social sizes", sizes.href, piece.querySelector(".piece-actions"));
  link("Open in Studio Image Tools", tools.href, targets);
  node(
    studio,
    "p",
    "Choose Load Composer artwork. Under Add post text, choose Fill from Composer post brief (JSON). Review the caption, alt text and reuse rights, then choose Make 4 social sizes.",
  );
  const exports = node(studio, "div");
  exports.className = "piece-actions";
  const notice = node(studio, "p");
  notice.setAttribute("role", "status");
  action(
    "Download the draft post brief (JSON)",
    "studioBrief",
    briefFile,
    exports,
    notice,
  );
  action(
    "Download credited post text (TXT)",
    "studioText",
    textFile,
    exports,
    notice,
  );
  node(
    studio,
    "p",
    "To work from a file, download the original and add it in Image Tools. Download the ZIP and keep the credited text with your crops.",
  );
  const local = node(studio, "div");
  local.className = "piece-actions";
  link("Download original file", download(0), local);
  link("Image Tools", "https://media.loftwah.com/tools/images", local);
  if (new URL(x.previewUrl).origin === "https://woodhouse.loftwah.com") {
    node(
      studio,
      "p",
      "In your Studio project, choose Library → Import from Woodhouse Share. Enter the asset ID and confirm you have permission to reuse the original.",
    );
    const field = node(node(studio, "label", "Share asset ID"), "input");
    field.readOnly = true;
    field.value = x.assetId;
    field.dataset.studioAssetId = "";
    const copy = node(studio, "button", "Copy asset ID");
    copy.type = "button";
    copy.dataset.copyStudioId = "";
    const msg = node(studio, "span");
    msg.setAttribute("role", "status");
    msg.dataset.studioIdStatus = "";
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(field.value);
        msg.textContent = "Asset ID copied.";
      } catch {
        if (signal.aborted) return;
        field.focus();
        field.select();
        msg.textContent = "Copy the selected asset ID.";
      }
    };
  } else
    node(
      studio,
      "p",
      "To use this image in a Studio project, upload the downloaded file through the project’s Library.",
    );
  link(
    "Open Media Studio",
    "https://composer.loftwah.com/media-studio/studio",
    studio,
  );
  const input = node(
    node(
      section,
      "label",
      installed
        ? "Use another copy of this original"
        : "Download the original above, then choose it here to make the ZIP.",
    ),
    "input",
  );
  input.type = "file";
  input.accept = "image/png,image/jpeg,image/webp";
  input.onchange = () => {
    selected = input.files[0];
    kit.disabled = !installed && !selected;
    status.textContent = "";
  };
  if (
    !installed &&
    (Object.hasOwn(originalDigests, x.assetId) ||
      Object.hasOwn(objects, x.assetId))
  ) {
    const save = action("Save installed original", "saveOriginal", async () => [
      x.assetId + "." + extension,
      await storedOriginal(),
    ]);
    save.hidden = true;
    const hint = node(section, "p");
    hint.setAttribute("role", "status");
    let checking = false;
    section.addEventListener("toggle", async () => {
      if (!section.open || checking || installed || signal.aborted) return;
      checking = true;
      try {
        const result = await archiveRead(
          "readDetailPart",
          { id: storedId, index: 0 },
          signal,
        );
        if (signal.aborted) return;
        if (result.status === 404) {
          hint.textContent =
            "This original isn’t installed. Choose a matching file to make the kit.";
          return;
        }
        if (result.status !== 200) throw Error();
        installed = true;
        save.hidden = false;
        kit.disabled = false;
        input.parentNode.firstChild.textContent =
          "Use another copy of this original";
        hint.textContent =
          "The installed file is checked against this catalogue before download.";
      } catch {
        if (!signal.aborted)
          hint.textContent =
            "Couldn’t check the installed original. Reopen this section to retry.";
      } finally {
        checking = false;
      }
    });
  }
  if (bluesky) {
    const draft = node(section, "details");
    draft.innerHTML =
      '<summary>Bluesky draft</summary><textarea data-gallery-bluesky-field aria-label="Bluesky draft text" rows="5" readonly></textarea><button type="button" data-gallery-copy-bluesky hidden>Copy Bluesky draft</button><p role="status" data-gallery-bluesky-status></p>';
    draft.querySelector("textarea").value = bluesky.text;
    node(draft, "p", bluesky.count + " of " + bluesky.limit + " characters");
  }
}
