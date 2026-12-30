import { connectApp } from "@fungi.computer/agar-browser";
let host;
if (parent !== window)
  connectApp({ host: "parent" })
    .then((session) => {
      host = session;
      addEventListener("pagehide", () => session.dispose(), { once: true });
    })
    .catch(() => console.warn("Host unavailable"));
export async function save(bytes, name, type) {
  const mime = type.split(";")[0];
  const data =
    typeof bytes === "string"
      ? new TextEncoder().encode(bytes)
      : new Uint8Array(bytes);
  let reason = "unavailable";
  try {
    if (host) {
      const result = await host.ui.requestBrowserAction({
        kind: "saveFile",
        name,
        mime,
        bytes: data,
      });
      if (result.kind === "saved") return;
      reason = result.reason;
    }
  } catch {}
  const dialog = document.createElement("dialog");
  const title = document.createElement("h2");
  title.textContent = "Save " + name;
  const hint = document.createElement("p");
  hint.textContent = "The host declined this download (" + reason + "). ";
  dialog.append(title, hint);
  if (typeof bytes === "string") {
    hint.textContent += "Copy the text below into a file with the same name.";
    const text = document.createElement("textarea");
    text.readOnly = true;
    text.rows = 10;
    text.value = bytes;
    text.style.width = "100%";
    text.ariaLabel = name;
    const select = document.createElement("button");
    select.textContent = "Select text";
    select.onclick = () => {
      text.focus();
      text.select();
    };
    dialog.append(text, select);
  } else
    hint.textContent +=
      "Your work is still here. Retry from a full browser window.";
  const close = document.createElement("button");
  close.textContent = "Close";
  close.onclick = () => dialog.close();
  dialog.append(close);
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
}
