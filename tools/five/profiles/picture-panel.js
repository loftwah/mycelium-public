import { slots, prepareImage, imageSource } from "./media.js";

export function picturePanel({ pane, draft, make, button, update, lock }) {
  pane.append(
    make("h2", "Pictures"),
    make(
      "p",
      "Choose a JPEG, PNG or WebP up to 10 MiB. The editor makes a smaller copy. When you show the profile, readers can keep that copy.",
      "hint",
    ),
  );
  window.linkarooie.cardPanel?.({ pane, draft, make, button, update, lock });
  const grid = make("div", undefined, "picture-grid");
  pane.append(grid);
  for (const [key, [name, width, height]] of Object.entries(slots)) {
    const section = make("section", undefined, "picture stack");
    section.dataset.slot = key;
    const top = make("div", undefined, "row");
    top.append(make("h3", name), make("small", width + " × " + height));
    section.append(top);
    const current = draft.media?.[key];
    const frame = make("div", undefined, "picture-frame");
    frame.style.aspectRatio = width + " / " + height;
    if (current) {
      const img = make("img");
      img.src = imageSource(current);
      img.alt = name + " preview";
      frame.append(img);
    } else
      frame.append(
        make("span", key === "avatar" ? "01" : key === "banner" ? "02" : "03"),
      );
    section.append(frame);
    const fit = make("select");
    fit.setAttribute("aria-label", name + " framing");
    fit.append(
      new Option("Fill from centre", "fill"),
      new Option("Fit whole picture", "fit"),
    );
    if (key === "shareImage") fit.value = "fit";
    const upload = make("input");
    upload.id = "lk-upload-" + key;
    upload.type = "file";
    upload.accept = "image/jpeg,image/png,image/webp";
    const label = make(
      "label",
      (current ? "Replace " : "Choose ") + name.toLowerCase(),
    );
    label.htmlFor = upload.id;
    label.append(upload);
    const change = (value) => {
      const media = { ...draft.media };
      if (value) media[key] = value;
      else delete media[key];
      const next = { ...draft, media };
      if (!Object.keys(media).length) delete next.media;
      const bytes = new TextEncoder().encode(JSON.stringify(next)).length;
      if (value && bytes > 524288)
        throw Error(
          "This collection would exceed 512 KiB. Remove another picture or shorten a field.",
        );
      update(
        next,
        name +
          (value ? " added." : " removed.") +
          " Save draft to keep this change.",
      );
      requestAnimationFrame(() =>
        document.getElementById(upload.id)?.focus({ preventScroll: true }),
      );
    };
    upload.onchange = () => {
      const file = upload.files[0];
      upload.value = "";
      if (file)
        lock(async () =>
          change(await prepareImage(file, key, fit.value === "fit")),
        );
    };
    section.append(fit, label);
    if (current)
      section.append(
        button(
          "Remove " + name.toLowerCase(),
          () => change(null),
          "remove-" + key,
        ),
      );
    grid.append(section);
  }
  pane.append(
    make(
      "p",
      Math.ceil(new TextEncoder().encode(JSON.stringify(draft)).length / 1024) +
        " / 512 KiB · Collection size including pictures. Choose framing before selecting the file.",
      "hint",
    ),
  );
}
