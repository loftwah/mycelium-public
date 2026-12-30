function artworkHistory(input) {
  const text = (s, max) =>
    typeof s === "string" && s.trim().length <= max ? s.trim() || null : null;
  const address = (value) => {
    const href = text(value, 2048);
    if (!href) return null;
    try {
      const u = new URL(href);
      if (
        u.origin === "https://woodhouse.loftwah.com" &&
        !u.username &&
        !u.password &&
        !u.search &&
        !u.hash &&
        /^\/campaign\/.+/.test(u.pathname)
      )
        return u.href;
    } catch {}
    return null;
  };
  if (!Array.isArray(input)) return [];
  return input.slice(0, 20).flatMap((row) => {
    const url = address(row?.url),
      label = text(row?.label, 200);
    return url && label
      ? [
          {
            url,
            label,
            note: text(row.note, 2000),
            sourceUrl: address(row.sourceUrl),
          },
        ]
      : [];
  });
}
function mountArtworkLinks(parent, x) {
  if (x.live || x.hiddenFromGallery) return;
  const link = (parent, label, href) => {
    if (!href) return;
    const url = new URL(href);
    if (url.protocol !== "https:" || url.username || url.password) return;
    const a = node(parent, "a", label);
    Object.assign(a, {
      href: url.href,
      target: "_blank",
      rel: "noopener noreferrer",
    });
  };
  const related = node(parent, "div");
  related.className = "artwork-taxonomy";
  const facet = (parent, key, value) => {
    const field = form.elements.namedItem(key);
    const option = Array.from(field.options).find((o) => o.value === value);
    const label =
      key === "category"
        ? option?.textContent || artworkLabel(value)
        : artworkLabel(value);
    const button = node(parent, "button", label);
    button.type = "button";
    button.dataset.artFacet = key;
    button.value = value;
    button.onclick = () => {
      if (!Array.from(field.options).some((o) => o.value === value))
        field.add(new Option(label, value));
      dlg.close();
      form.reset();
      q.value = "";
      shelf = false;
      scope.value = "all";
      field.value = value;
      reset();
      showResults();
    };
  };
  facet(related, "project", x.project);
  facet(related, "category", x.category);
  const edit = teamEdits.find(
    (row) => row.assetId === x.assetId && row.revision === x.revision,
  );
  const tags = [...new Set([...x.tags, ...(edit?.tags ?? [])])];
  if (tags.length) {
    const list = node(related, "ul");
    list.setAttribute("aria-label", "Tags");
    for (const tag of tags) facet(node(list, "li"), "tag", tag);
  }
  const formats = [
    ...new Map(
      [
        x.original ?? { url: x.previewUrl, label: "Preview" },
        ...(x.formats ?? []),
      ].map((file) => [file.url, file]),
    ).values(),
  ];
  if (formats.length > 1) {
    const section = node(parent, "details");
    section.dataset.artFormats = "";
    node(section, "summary", "Available formats");
    const files = node(section, "ul");
    formats.forEach((file, i) => {
      const dimensions =
        file.width && file.height
          ? " · " + file.width + " × " + file.height
          : "";
      const query = new URLSearchParams({
        id: x.assetId,
        file: String(i),
        revision: x.revision,
      });
      link(
        node(files, "li"),
        file.label + dimensions,
        "https://composer.loftwah.com/api/share-artwork-download?" + query,
      );
    });
  }
  const versions = artworkHistory(x.versions);
  if (versions.length) {
    const history = node(parent, "details");
    history.dataset.artHistory = "";
    node(history, "summary", "Earlier versions");
    const list = node(history, "ul");
    for (const v of versions) {
      const item = node(list, "li");
      link(item, v.label, v.url);
      if (v.note) node(item, "p", v.note);
      link(item, "Source notes for " + v.label, v.sourceUrl);
    }
  }
  const section = node(parent, "details");
  section.dataset.artSources = "";
  node(section, "summary", "Source and project kits");
  const links = node(section, "div");
  link(links, "Visit project", x.projectUrl);
  link(links, "Project share kit", x.shareUrl);
  if (
    x.kitUrl &&
    (spinArchiveAvailable ||
      !x.kitUrl.endsWith("/campaign/spin/arcade/spin-arcade.zip"))
  )
    link(links, "Open social kit", x.kitUrl);
  link(links, "Source record", x.sourceUrl);
}
