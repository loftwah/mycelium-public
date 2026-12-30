// Profile cards stay local until a separate save and visibility confirmation.
import {
  PRESETS,
  RENDERER,
  recipe,
  renderProfile,
} from "../../../launch-kit/modules/profile.js";
import {
  profileSeed,
  openArchive,
  cardReceipt,
} from "../../../launch-kit/modules/profile-import.js";
import { zip } from "../../../launch-kit/modules/archive.js";
import { sha256 } from "../../../launch-kit/modules/contract.js";
import font from "../../../launch-kit/brand/space-latin-20261018.woff2";
import { prepareImage, imageSource } from "./media.js";

const encode = (value) =>
  new TextEncoder().encode(JSON.stringify(value, null, 2) + "\n");
const decode = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
let face;
async function loadFont() {
  if (face) return;
  if ((await sha256(font)) !== RENDERER.fontSha256)
    throw Error("Launch Kit font changed. Reopen the app.");
  const f = await new FontFace("Space Grotesk", font, {
    weight: "300 700",
  }).load();
  document.fonts.add(f);
  face = f;
}

async function seedFor(draft) {
  const { title: name, handle, intro: description } = draft.config;
  if (!handle.trim() || !name.trim())
    throw Error("Choose a name and handle in Profile first.");
  const text = {
    name,
    handle,
    description,
    alt: "Shared-link image for " + name,
  };
  const revision = await sha256(encode(text));
  const seed = {
    format: "linkarooie.profile-snapshot",
    version: 1,
    profile: { id: "oyster-" + handle, revision },
    text,
  };
  profileSeed(seed);
  return seed;
}

function pack(saved, image) {
  const receipt = cardReceipt(saved, {
    name: image.name,
    sha256: image.name.slice(8, -4),
  });
  return zip(
    new Map([
      [image.name, image.bytes],
      ["profile-card.json", encode(saved)],
      ["share-card.json", encode(receipt)],
    ]),
  );
}

export function cardPanel({ pane, draft, make, button, update, lock }) {
  const section = make("section", undefined, "stack case");
  section.id = "lk-card-studio";
  const head = make("div", undefined, "row");
  head.append(
    make("h3", "Profile card"),
    make("small", "LAUNCH KIT  /  1200 × 630"),
  );
  const label = make("label", "Layout"),
    layout = make("select");
  layout.id = "lk-card-layout";
  for (const p of PRESETS) layout.add(new Option(p.name, p.id));
  label.append(layout);
  const note = make("p", undefined, "hint");
  const keys = make("div", undefined, "keys");
  const feedback = make("output");
  feedback.id = "lk-card-message";
  feedback.setAttribute("role", "status");
  const review = make("div", undefined, "stack");
  review.hidden = true;
  const clear = () => {
    review.replaceChildren();
    review.hidden = true;
    feedback.textContent = "";
  };
  layout.onchange = () => {
    clear();
    note.textContent = PRESETS.find((v) => v.id === layout.value).instructions;
  };
  layout.onchange();
  const save = async (name, bytes, type) => {
    await window.linkarooie.save(name, new Blob([bytes], { type }));
    // Oyster can acknowledge a request even when a browser drops a burst.
    // Pace only file actions. Leave editing and the comparison available.
    const exports = section.querySelectorAll(
      "#lk-card-snapshot, #lk-card-png, #lk-card-zip",
    );
    for (const control of exports) control.disabled = true;
    setTimeout(() => {
      for (const control of exports) control.disabled = false;
    }, 350);
    feedback.textContent =
      "Check Downloads for " + name + ". If it’s missing, wait a moment and try again.";
  };
  const run = (fn) =>
    lock(async () => {
      try {
        await fn();
      } catch (e) {
        feedback.textContent = e.message || "Could not prepare the card.";
        throw e;
      }
    });
  async function inspect(saved, image) {
    const seed = await seedFor(draft);
    if (
      saved.profile.id !== seed.profile.id ||
      saved.profile.revision !== seed.profile.revision ||
      ["name", "handle", "description"].some(
        (k) => saved.text[k] !== seed.text[k],
      )
    )
      throw Error(
        "This card belongs to different profile text. Restore the name, handle and introduction or make a new card.",
      );
    const bytes = image.bytes;
    const file = new File([bytes], image.name, { type: "image/png" });
    const prepared = await prepareImage(file, "shareImage", true);
    const media = { ...draft.media, shareImage: prepared },
      next = { ...draft, media };
    const fits =
      new TextEncoder().encode(JSON.stringify(next)).length <= 524288;
    const block = make("div", undefined, "card-comparison");
    block.style.cssText =
      "display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px";
    const figure = (title, source, alt) => {
      const group = make("div", undefined, "stack"),
        img = make("img");
      img.style.cssText = "width:100%;aspect-ratio:1200/630;border-radius:8px";
      img.src = source;
      img.alt = alt;
      group.append(make("small", title), img);
      block.append(group);
    };
    if (draft.media?.shareImage)
      figure(
        "CURRENT DRAFT",
        imageSource(draft.media.shareImage),
        "Current social preview",
      );
    figure("PROPOSED PREVIEW", imageSource(prepared), saved.text.alt);
    const details = make("details");
    details.append(
      make("summary", "Check original PNG and description"),
      make("p", saved.text.alt),
      make("p", image.name, "hint"),
    );
    const actions = make("div", undefined, "keys");
    const apply = button(
      "Use as social preview",
      () => {
        if (!fits) return;
        update(
          next,
          "Social preview changed in this draft. Undo to restore the earlier picture. Save draft to keep the change.",
        );
      },
      "card-apply",
      "primary",
    );
    apply.disabled = !fits;
    const archive = pack(saved, image);
    actions.append(
      button(
        "Save PNG",
        () => run(() => save(image.name, bytes, "image/png")),
        "card-png",
      ),
      button(
        "Save card ZIP",
        () => run(() => save("profile-card.zip", archive, "application/zip")),
        "card-zip",
      ),
      button(
        "Cancel",
        () => {
          clear();
          layout.focus();
        },
        "card-cancel",
      ),
    );
    review.replaceChildren(
      block,
      details,
      actions,
      make(
        "p",
        fits
          ? "The PNG and ZIP keep the original image. The profile uses the smaller JPEG shown above. Readers see no change until you save and show this profile again."
          : "This preview would exceed the 512 KiB collection limit. Save the PNG or ZIP and reduce the collection before applying.",
        "hint",
      ),
      apply,
    );
    review.hidden = false;
    feedback.textContent = "Review the card before changing your draft.";
    review.scrollIntoView({ block: "nearest" });
  }
  keys.append(
    button(
      "Make card",
      () =>
        run(async () => {
          clear();
          feedback.textContent = "Rendering locally…";
          const seed = await seedFor(draft);
          const r = {
              ...recipe(layout.value),
              profile: seed.profile,
              text: seed.text,
            },
            sources = {};
          for (const [role, slot] of [
            ["portrait", "avatar"],
            ["banner", "banner"],
          ]) {
            if (layout.value === "typography" || !draft.media?.[slot]) continue;
            const bytes = decode(draft.media[slot]);
            sources[role] = new Blob([bytes], { type: "image/jpeg" });
            r.assets[role] = {
              path: role + ".jpg",
              sha256: await sha256(bytes),
              included: false,
            };
          }
          await loadFont();
          const { asset, recipe: saved } = await renderProfile(r, sources);
          await inspect(saved, asset);
        }),
      "card-render",
      "primary",
    ),
    button(
      "Save text for Launch Kit",
      () =>
        run(async () =>
          save(
            "profile-snapshot.json",
            encode(await seedFor(draft)),
            "application/json",
          ),
        ),
      "card-snapshot",
    ),
  );
  const upload = make("input");
  upload.id = "lk-card-open";
  upload.type = "file";
  upload.accept = ".zip,application/zip";
  const pick = make("label", "Open a Launch Kit card ZIP");
  pick.append(upload);
  upload.onchange = () => {
    const file = upload.files[0];
    upload.value = "";
    if (file)
      run(async () => {
        clear();
        feedback.textContent = "Checking the PNG and receipt…";
        const { saved, image } = await openArchive(file);
        await inspect(saved, image);
      });
  };
  section.append(
    head,
    make(
      "p",
      "Make a card from your name, handle and introduction. Picture layouts use attached copies. The text file contains only those words, an image description and a profile reference. The ZIP includes a rendered PNG, recipe and receipt. Keep your source pictures separately.",
      "hint",
    ),
    label,
    note,
    keys,
    pick,
    feedback,
    review,
  );
  pane.append(section);
}
