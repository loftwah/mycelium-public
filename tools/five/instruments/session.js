import { memberLibrary } from "./library-client.mjs";
const temporary = new Map();
let sessionOnly = false,
  opening,
  reconnect = false,
  refreshLibrary,
  remote = false,
  control,
  notice,
  transition = Promise.resolve();
function sessionStore(key, value, remove) {
  if (remove) return void temporary.delete(key);
  if (value !== undefined) {
    temporary.set(key, structuredClone(value));
    return key;
  }
  return key
    ? structuredClone(temporary.get(key))
    : [...temporary.keys()].sort();
}
const account = memberLibrary(
  (method, input) => window.callSpin(method, input),
  (n, total) => {
    if (notice)
      notice.textContent =
        "Transferring " + Math.floor((n * 100) / total) + "%";
  },
);
function renderLibrary(root, ready) {
  if (!root || control) return;
  control = document.createElement("section");
  control.id = "sp-session-warning";
  control.style.cssText =
    "font:600 14px/1.4 system-ui;color:#16191b;background:#ffb564;padding:9px 12px;border-radius:6px;margin:4px 0 10px";
  root.querySelector('[data-page="beats"]').prepend(control);
  notice = document.createElement("span");
  notice.setAttribute("role", "status");
  const refresh = () => {
    control.replaceChildren(notice);
    const file = root.querySelector("#sp-file");
    if (file)
      file.parentNode.firstChild.textContent = remote
        ? "Import audio to account"
        : "Import audio";
    if (remote) {
      delete root.dataset.sessionOnly;
      root.dataset.memberLibrary = "on";
    } else {
      root.dataset.sessionOnly = "true";
      delete root.dataset.memberLibrary;
    }
    root.querySelector(".sp-head small").textContent = remote
      ? "Private Oyster library"
      : "This tab only · Export in My beats";
    root.querySelector('[data-do="save"]').textContent = remote
      ? "Save"
      : "Keep in tab";
    root.querySelector('[data-do="storeKit"]').textContent = remote
      ? "Save kit"
      : "Keep kit in tab";
    const skins = root.querySelector('[data-page="skins"] p:last-child');
    if (skins)
      skins.textContent = remote
        ? "Your finish is saved in this account. Fan designs are unofficial."
        : "This finish lasts for this tab. Fan designs are unofficial.";
    notice.textContent = remote
      ? "Account saving is on, including imported samples. "
      : "This tab only. Export Project before leaving. For your own sounds, choose With samples. ";
    const button = (label, fn) => {
      const node = document.createElement("button");
      node.type = "button";
      node.style.cssText =
        "margin:4px;min-height:44px;padding:8px;background:#242627;color:white;border:1px solid #111;border-radius:6px";
      node.textContent = label;
      node.onclick = (e) => {
        e.stopPropagation();
        fn();
      };
      control.append(node);
    };
    const confirm = (text, label, fn) => {
      control.replaceChildren(notice);
      notice.textContent = text;
      button(label, () => {
        control.replaceChildren(notice);
        notice.textContent = "Updating library…";
        transition = transition
          .then(fn)
          .then(refresh)
          .catch((error) => {
            refresh();
            notice.textContent = error.message + " ";
          });
      });
      button("Cancel", refresh);
    };
    if (account.stale) {
      notice.textContent += "Library changed. Reopen Spin after exporting. ";
      return;
    }
    if (!ready) {
      notice.textContent += "Account storage unavailable. ";
      return;
    }
    if (reconnect)
      notice.textContent =
        "Library reconnected. Export this tab and reopen Spin to load your saved work. ";
    if (remote || reconnect)
      button("Pause saving", () =>
        confirm(
          "New edits will stay in this tab. Your saved library will remain in your account. Export before leaving. ",
          "Pause",
          async () => {
            await account.change("pause");
            reconnect = remote = false;
          },
        ),
      );
    else
      button("Use account storage", () =>
        confirm(
          "This saves projects, settings and imported sounds to your Oyster account, including future edits. If you paused an existing library, export this tab first and reopen Spin to resume it. ",
          "Save to my account",
          async () => {
            const result = await account.copy([...temporary]);
            reconnect = result === "reopen";
            remote = result === "saved";
          },
        ),
      );
    button("Delete library", () =>
      confirm(
        "Delete all SP-16 projects, kits, samples and preferences saved to this Oyster account? Export first. This cannot be undone. ",
        "Delete my library",
        async () => {
          await account.change("erase");
          reconnect = remote = false;
          temporary.clear();
        },
      ),
    );
  };
  refreshLibrary = refresh;
  refresh();
}
async function startLibrary() {
  sessionOnly = true;
  const root = document.getElementById("sp16");
  try {
    if (typeof window.callSpin !== "function") throw Error();
    remote = (await account.state()).enabled;
    renderLibrary(root, true);
  } catch {
    renderLibrary(root, false);
  }
}
export async function store(key, value, remove = false) {
  if (!sessionOnly) {
    try {
      return await databaseStore(key, value, remove);
    } catch (error) {
      if (
        db ||
        remove ||
        value !== undefined ||
        !["SecurityError", "InvalidStateError", "NotAllowedError"].includes(
          error?.name,
        )
      )
        throw error;
      opening ??= startLibrary();
    }
  }
  await opening;
  await transition;
  if (!remote) return sessionStore(key, value, remove);
  try {
    const result = await account.store(key, value, remove);
    if (key && (remove || value !== undefined || result !== undefined))
      sessionStore(key, value === undefined ? result : value, remove);
    if (
      notice &&
      !account.stale &&
      control?.childElementCount === 3 &&
      control.children[1].textContent === "Pause saving"
    )
      notice.textContent = "Account saving is on, including imported samples. ";
    return result;
  } catch (error) {
    if (account.stale) {
      remote = false;
      refreshLibrary?.();
    }
    if (notice) notice.textContent = error.message + " Export before closing. ";
    throw error;
  }
}
