import { compose } from "./here-there/mount.js";
import { lookup, upload, download } from "./postcard-client.mjs";
import css from "./guest.css";
const style = document.createElement("style");
style.textContent = css;
document.head.append(style);
export function guestbook(ui, handle, version, mode = "featured") {
  const { root } = ui;
  root.className = "lk-guest";
  let review = false,
    before = 2147483647,
    busy = false;
  const el = (tag, text = "") => {
    const e = document.createElement(tag);
    e.textContent = text;
    return e;
  };
  const button = (text, fn) => {
    const b = el("button", text);
    b.type = "button";
    b.onclick = () => run(fn);
    return b;
  };
  const note = el("output");
  note.setAttribute("role", "status");
  async function run(fn) {
    if (busy) return;
    busy = true;
    note.textContent = "Working…";
    try {
      await fn();
    } catch (e) {
      note.textContent =
        e.friendly ||
        "Could not confirm the change. Refresh before trying again.";
    } finally {
      busy = false;
    }
  }
  async function call(method, input) {
    const r = await window.profileMethod(method, input);
    if (r.status !== 200) throw { friendly: r.error, status: r.status };
    return JSON.parse(r.data);
  }
  let editor,
    reference = "";
  function remember(value) {
    reference = value;
    const field = root.querySelector("[data-submission]");
    if (field) field.value = value;
  }
  ui.panel.addEventListener("close", () => editor?.abort(), { once: true });
  async function load(message = "") {
    editor?.abort();
    root.replaceChildren(
      note,
      button("Refresh", () => load()),
    );
    const { mine, invite, item, state } = await call("guestPage", {
      handle,
      review,
      ...(mode === "book" ? { guestbook: true } : {}),
      before,
    });
    if (item?.photo) {
      item.png = await download(call, item.photo, review, (i, total) => {
        if (!ui.panel.open) throw { friendly: "Closed." };
        note.textContent =
          "Opening picture " + Math.floor((i * 100) / total) + "%";
      });
    }
    const nav = el("nav");
    nav.append(button("Refresh", () => load()));
    const accepting = state === "full" || Boolean(invite);
    if (mine) {
      nav.append(
        button(review ? "Featured" : "Review postcards", () => {
          review = !review;
          before = 2147483647;
          return load();
        }),
      );
      nav.append(
        button(
          accepting ? "Pause submissions" : "Accept postcards",
          async () => {
            await call("inviteGuests", { handle, version, open: !accepting });
            await load(
              accepting
                ? "Submissions paused."
                : "Members can send postcards until you pause or show a new profile version.",
            );
          },
        ),
      );
    }
    root.replaceChildren(
      el(
        "h2",
        review
          ? "Review postcards"
          : mode === "book"
            ? "Approved postcards"
            : "Here / there",
      ),
      nav,
      note,
    );
    note.textContent = state === "full" ? "" : message;
    if (item) {
      const card = el("article");
      if (item.png) {
        const img = el("img");
        img.alt = item.caption;
        img.src = "data:image/png;base64," + item.png;
        card.append(img);
      }
      card.append(el("p", item.caption), el("strong", item.author || "Guest"));
      if (review) {
        card.append(
          el(
            "p",
            JSON.parse(item.history)
              .map(([s, t]) => s + " · " + new Date(t).toLocaleString())
              .join("\n"),
          ),
        );
        const options = {
          pending: ["Approve", "Reject"],
          approved: ["Show in guestbook", "Feature", "Withdraw"],
          listed: ["Feature", "Withdraw"],
          featured: ["Withdraw"],
        };
        for (const label of options[item.state] || [])
          card.append(
            button(label, async () => {
              await call("reviewPostcard", {
                id: item.id,
                revision: item.revision,
                action:
                  label === "Show in guestbook" ? "list" : label.toLowerCase(),
              });
              await load(
                label === "Approve"
                  ? "Approved privately. Show in guestbook makes it visible to members. Feature also adds it to the featured list."
                  : "Review saved.",
              );
            }),
          );
        const remove = el("button", "Delete postcard");
        remove.type = "button";
        const confirm = el("div");
        confirm.setAttribute("role", "group");
        confirm.setAttribute("aria-label", "Delete postcard");
        confirm.hidden = true;
        const cancel = el("button", "Cancel");
        cancel.type = "button";
        cancel.onclick = () => {
          if (busy) return;
          confirm.hidden = true;
          remove.hidden = false;
          remove.focus();
        };
        remove.onclick = () => {
          if (busy) return;
          remove.hidden = true;
          confirm.hidden = false;
          cancel.focus();
        };
        const erase = button("Delete permanently", async () => {
          await call("reviewPostcard", {
            id: item.id,
            revision: item.revision,
            action: "delete",
          });
          await load("Postcard deleted.");
          root.querySelector("nav button")?.focus();
        });
        confirm.append(
          el(
            "p",
            "Delete this postcard and its picture? You can’t undo this. The private moderation record stays.",
          ),
          cancel,
          erase,
        );
        card.append(remove, confirm);
      }
      root.append(card);
      if (item.seq > 1)
        root.append(
          button("Older", () => {
            before = item.seq;
            return load();
          }),
        );
    } else
      root.append(
        el(
          "p",
          before !== 2147483647
            ? "No older postcards."
            : review
              ? "No postcards to review."
              : mode === "book"
                ? "No approved postcards to show yet."
                : "No featured postcards yet.",
        ),
      );
    if (before !== 2147483647)
      root.append(
        button("Newest", () => {
          before = 2147483647;
          return load();
        }),
      );
    if (mode === "book") return;
    if (state === "full")
      root.append(el("p", "This guestbook is full. Try again later."));
    if (state === "paused")
      root.append(el("p", "Postcard submissions are paused."));
    if (!review) {
      const panel = el("details");
      const field = el("input");
      field.dataset.submission = "";
      field.value = reference;
      field.autocomplete = "off";
      field.maxLength = 36;
      const label = el("label", "Submission reference");
      label.append(field);
      const result = el("output");
      result.setAttribute("role", "status");
      field.oninput = () => {
        reference = field.value;
        result.textContent = "";
      };
      const check = button("Check receipt", async () => {
        const id = field.value.trim().toLowerCase();
        note.textContent = "";
        if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) {
          result.textContent =
            "Enter the reference shown when you sent the postcard.";
          return;
        }
        field.disabled = true;
        result.textContent = "Checking…";
        try {
          const found = await lookup(call, handle, id);
          result.textContent = found
            ? "Received for review. This receipt confirms delivery only."
            : "No receipt found for this account and guestbook. Check again before resending.";
        } catch {
          result.textContent =
            "Couldn’t check the receipt. Keep your reference and try again.";
        } finally {
          field.disabled = false;
        }
      });
      panel.append(
        el("summary", "Check a postcard submission"),
        label,
        check,
        result,
      );
      root.append(panel);
    }
    if (!invite || review) return;
    const form = el("form");
    const field = (text, type, max) => {
      const label = el("label", text),
        input = el("input");
      input.type = type;
      if (max) input.maxLength = max;
      label.append(input);
      form.append(label);
      return input;
    };
    form.append(el("h3", "Send a postcard to @" + handle));
    const author = field("Display name (optional)", "text", 60);
    const caption = field("Message or photo description", "text", 160);
    caption.required = true;
    const photo = field("Optional PNG · up to 1 MiB", "file");
    photo.accept = "image/png";
    const consent = field(
      "I have permission to share this with the profile owner and other members.",
      "checkbox",
    );
    consent.required = true;
    const send = el("button", "Send for review");
    form.append(
      el(
        "p",
        "The owner can show this in the guestbook or feature it in Oyster. Rejecting or withdrawing removes the image. The owner retains the message and review history.",
      ),
      send,
    );
    const stop = el("button", "Cancel upload");
    stop.type = "button";
    stop.hidden = true;
    form.append(stop);
    const uncertain = new Map();
    form.onsubmit = (e) => {
      e.preventDefault();
      run(async () => {
        const file = photo.files[0];
        const payload = {
          author: author.value.trim(),
          caption: caption.value.trim(),
          handle,
          invite,
          consent: consent.checked,
        };
        if (!payload.caption)
          throw { friendly: "Add a message or photo description." };
        // An explicit retry of an uncertain submission must keep its original
        // identity. The backend also checks the actual bytes before replay.
        const key = JSON.stringify([
          payload.author,
          payload.caption,
          file?.name,
          file?.size,
          file?.lastModified,
        ]);
        if (uncertain.has(key)) payload.operationId = uncertain.get(key);
        const controller = new AbortController();
        const abort = () => controller.abort();
        ui.panel.addEventListener("close", abort, { once: true });
        stop.onclick = abort;
        const controls = [author, caption, photo, consent, send];
        controls.forEach((c) => (c.disabled = true));
        try {
          const receipt = await upload(
            call,
            payload,
            file,
            controller.signal,
            (n, total) => {
              stop.hidden = false;
              note.textContent =
                "Sending picture " + Math.floor((n * 100) / total) + "%";
            },
            () => {
              stop.hidden = true;
              note.textContent = "Checking your postcard…";
            },
          );
          uncertain.delete(key);
          remember(receipt.operationId);
        } catch (e) {
          if (e.operationId) {
            uncertain.set(key, e.operationId);
            remember(e.operationId);
          }
          throw e;
        } finally {
          ui.panel.removeEventListener("close", abort);
          stop.hidden = true;
          controls.forEach((c) => (c.disabled = false));
        }
        form.reset();
        note.textContent =
          "Sent for review. The owner decides whether to show your postcard. Submission reference " +
          reference +
          ".";
        note.scrollIntoView({ block: "nearest" });
      });
    };
    editor = new AbortController();
    compose(root, call, handle, invite, editor.signal, remember);
    const extra = el("details");
    extra.append(el("summary", "Send a finished PNG or a plain message"), form);
    root.append(extra);
    if (mode === "write") {
      const message = root
        .querySelector("[data-composer]")
        .shadowRoot.querySelector("#postcard-message");
      message.focus();
      message.scrollIntoView({ block: "center" });
    }
  }
  run(() => load());
}
