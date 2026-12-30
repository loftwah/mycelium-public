  const review = piece.querySelector<HTMLDetailsElement>(
    "[data-artwork-review]",
  );
  if (!review) return;
  const form = review.querySelector<HTMLFormElement>("form")!;
  const note = form.querySelector<HTMLTextAreaElement>("textarea")!;
  const vote = form.querySelector<HTMLFieldSetElement>("fieldset")!;
  const quality = form.querySelector<HTMLFieldSetElement>(".gallery-quality")!;
  const status = form.querySelector<HTMLElement>("[data-review-status]")!;
  const save = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const remove = form.querySelector<HTMLButtonElement>("[data-review-remove]")!;
  const retry = form.querySelector<HTMLButtonElement>("[data-review-retry]")!;
  const identity = {
    assetId: form.dataset.assetId!,
    revision: form.dataset.revision!,
  };
  let loaded = false;
  let busy = false;
  let existing: ShareFeedback | null = null;

  function show(item: ShareFeedback | null) {
    existing = item;
    for (const radio of vote.querySelectorAll<HTMLInputElement>("input"))
      radio.checked = radio.value === item?.vote;
    for (const radio of quality.querySelectorAll<HTMLInputElement>("input"))
      radio.checked = radio.value === String(item?.quality ?? "");
    note.value = item?.note ?? "";
    remove.hidden = !item;
  }

  async function request(action?: "save" | "remove") {
    if (busy) return;
    const input = new FormData(form);
    busy = retry.disabled = remove.disabled = true;
    vote.disabled = quality.disabled = note.disabled = save.disabled = true;
    status.textContent = action
      ? action === "save"
        ? "Saving…"
        : "Removing…"
      : "Loading your feedback…";
    try {
      const response = await fetch(
        action
          ? feedbackApi
          : `${feedbackApi}?${new URLSearchParams(identity)}`,
        {
          ...(action && {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              action === "save"
                ? {
                    ...identity,
                    action,
                    vote: input.get("vote"),
                    reasons: [],
                    note: input.get("note"),
                    quality: input.get("quality") ? Number(input.get("quality")) : null,
                  }
                : { ...identity, action },
            ),
          }),
          cache: "no-store",
        },
      );
      const result = await response.json();
      if (!response.ok) throw Error(result.error ?? "Feedback is unavailable.");
      loaded = true;
      retry.hidden = true;
      show(result.item);
      renderQuickLike(identity.assetId, identity.revision, Boolean(result.liked ?? result.item?.liked));
      status.textContent =
        action === "save"
          ? "Private feedback saved."
          : action === "remove"
            ? "Feedback removed."
            : existing
              ? "You have saved feedback on this version."
              : "";
      if (action === "remove") save.focus();
    } catch (error) {
      status.textContent =
        error instanceof Error
          ? error.message
          : "Feedback is unavailable. Try again.";
      retry.hidden = loaded;
    } finally {
      busy = retry.disabled = remove.disabled = false;
      vote.disabled = quality.disabled = note.disabled = save.disabled = !loaded;
    }
  }

  review.addEventListener("toggle", () => {
    if (review.open && !loaded) void request();
  });
  retry.addEventListener("click", () => void request());
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void request("save");
  });
  remove.addEventListener("click", () => void request("remove"));
  if (review.open) void request();
