let teamEdits = [],
  canCurate = false,
  curationBusy = false;
const teamStatus = node(nav, "output");
teamStatus.setAttribute("role", "status");
const refreshTeam = node(nav, "button", "Refresh gallery tags");
refreshTeam.type = "button";
refreshTeam.id = "refresh-curation";
const edited = node(nav, "details");
edited.hidden = true;
css.textContent +=
  ".team-art{margin:14px 0;padding:12px;border:1px solid #8888;border-radius:8px;overflow-wrap:anywhere}.team-art input[type=text]{display:block;width:100%;box-sizing:border-box;font:inherit;padding:10px;margin:8px 0}.team-art input[type=checkbox]{appearance:auto;width:18px;height:18px}.team-art label{display:block;padding:8px 0}.team-art button{margin:4px}.team-art output{display:block}";
function currentEdit(x) {
  return items.get(x.id)?.revision === x.revision;
}
function updateTeamTags() {
  const tag = form.elements.namedItem("tag");
  if (tag?.tagName !== "SELECT") return;
  const saved = tag.value;
  for (const option of tag.querySelectorAll("[data-team]")) option.remove();
  const known = new Set([...tag.options].map((o) => o.value));
  for (const value of [...new Set(teamEdits.flatMap((x) => x.tags))].sort()) {
    if (known.has(value)) continue;
    const option = new Option(value, value);
    option.dataset.team = "1";
    tag.add(option);
  }
  if ([...tag.options].some((x) => x.value === saved)) tag.value = saved;
}
async function readTeam() {
  if (curationBusy) return false;
  curationBusy = refreshTeam.disabled = true;
  try {
    let query = {},
      version,
      owner;
    const all = [];
    do {
      const page = await window.callShare("readCuration", query);
      if (
        page.status !== 200 ||
        !Array.isArray(page.items) ||
        !Number.isSafeInteger(page.version) ||
        (version !== undefined &&
          (version !== page.version || owner !== page.owner))
      )
        throw Error();
      version = page.version;
      owner = page.owner;
      all.push(...page.items);
      if (!page.after) break;
      if (page.after <= (query.after || "")) throw Error();
      query = { after: page.after, version };
    } while (true);
    canCurate = owner === true;
    teamEdits = all.filter(currentEdit).map((x) => ({ ...x, assetId: x.id }));
    updateTeamTags();
    edited.replaceChildren();
    edited.hidden = !canCurate || !all.length;
    if (canCurate) {
      node(edited, "summary", "Curated artwork (" + all.length + ")");
      for (const x of all) {
        const b = node(
          edited,
          "button",
          currentEdit(x)
            ? items.get(x.id).title
            : "Remove old settings for " + x.id,
        );
        b.type = "button";
        b.onclick = () => {
          if (currentEdit(x)) {
            open(items.get(x.id));
            review.querySelector(".team-art")?.scrollIntoView();
            return;
          }
          if (!b.dataset.confirm) {
            b.dataset.confirm = "yes";
            b.textContent =
              "Confirm removal of " +
              x.id +
              " · " +
              [x.featured ? "Featured" : "", ...x.tags]
                .filter(Boolean)
                .join(", ");
            return;
          }
          b.disabled = true;
          removeOld(x, b);
        };
      }
    }
    teamStatus.textContent = "";
    render();
    return true;
  } catch {
    teamStatus.textContent = "Gallery tags could not refresh. Try again.";
    return false;
  } finally {
    curationBusy = refreshTeam.disabled = false;
  }
}
refreshTeam.onclick = async () => {
  if (await readTeam()) reset();
};
function expectedEdit(x) {
  return x ? { featured: x.featured, tags: x.tags } : null;
}
async function removeOld(x, b) {
  try {
    const reply = await window.callShare("saveCuration", {
      id: x.id,
      revision: x.revision,
      previous: expectedEdit(x),
      featured: false,
      tags: [],
    });
    if (reply.status !== 200) throw Error();
    await readTeam();
  } catch {
    teamStatus.textContent =
      "Could not remove old settings. Refresh gallery tags and check again.";
    b.disabled = false;
  }
}
function mountCuration(parent, x) {
  if (x.live || x.hiddenFromGallery || x.assetId.startsWith("live-")) return;
  const original = items.get(x.assetId);
  if (!original) return;
  const current = teamEdits.find((row) => row.id === x.assetId);
  parent.querySelector("[data-curated-tags]")?.remove();
  if (current)
    node(
      parent,
      "p",
      [current.featured ? "Featured" : "", ...current.tags]
        .filter(Boolean)
        .join(" · "),
    ).dataset.curatedTags = "";
  if (!canCurate) return;
  const panel = node(parent, "fieldset");
  panel.className = "team-art";
  node(panel, "legend", "Curate for this Team");
  node(panel, "p", "Source tags · " + (original.tags.join(", ") || "None"));
  const label = node(panel, "label"),
    feature = node(label, "input");
  feature.type = "checkbox";
  feature.checked = !!current?.featured;
  label.append(" Featured");
  const tags = node(
    node(panel, "label", "Add up to 12 tags separated by commas"),
    "input",
  );
  tags.type = "text";
  tags.value = current?.tags.join(", ") || "";
  const save = node(panel, "button", "Save gallery settings"),
    status = node(panel, "output");
  status.setAttribute("role", "status");
  save.type = "button";
  save.onclick = async () => {
    const values = tags.value
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    if (
      values.length > 12 ||
      values.some((t) => !/^[a-z0-9][a-z0-9 -]{0,47}$/.test(t))
    ) {
      status.textContent =
        "Use up to 12 tags of 48 characters each. Start with a letter or number and use letters, numbers, spaces or hyphens.";
      return;
    }
    if (!current && !feature.checked && !values.length) {
      status.textContent = "No changes to save.";
      return;
    }
    save.disabled = feature.disabled = tags.disabled = true;
    try {
      const response = await window.callShare("saveCuration", {
        id: x.assetId,
        revision: x.revision,
        previous: expectedEdit(current),
        tags: values,
        featured: feature.checked,
      });
      if (response.status === 409) {
        status.textContent =
          "This artwork changed. Copy your tags, refresh gallery tags and reopen the artwork.";
        tags.disabled = false;
        return;
      }
      if (response.status !== 200) throw Error();
      if (!(await readTeam())) {
        status.textContent =
          "Saved. Refresh gallery tags before editing again.";
        return;
      }
      reset();
      if (panel.isConnected && canCurate) {
        panel.remove();
        mountCuration(parent, x);
        parent.querySelector(".team-art output").textContent =
          "Gallery settings saved.";
      }
    } catch {
      status.textContent =
        "Could not confirm this change. Refresh gallery tags before retrying.";
      tags.disabled = feature.disabled = save.disabled = false;
    }
  };
}
