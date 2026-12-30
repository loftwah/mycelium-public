import type { AppRoot } from "@fungi.computer/agar";
let client: AppRoot | undefined;
export function attach(root: AppRoot) {
  client = root;
}
export async function send(
  action: "saveFile" | "copyText",
  text: string,
  name: string,
) {
  try {
    if (client) {
      const result = await client.ui.requestBrowserAction(
        action === "saveFile"
          ? {
              kind: action,
              name,
              mime: "text/plain",
              bytes: new TextEncoder().encode(text),
            }
          : { kind: action, text },
      );
      if (result.kind === "saved") return "Download requested.";
      if (result.kind === "copied") return "Copied.";
    } else if (action === "copyText") {
      await navigator.clipboard.writeText(text);
      return "Copied.";
    } else if (parent === window) {
      const a = document.createElement("a");
      a.href = "data:text/plain;charset=utf-8," + encodeURIComponent(text);
      a.download = name;
      a.click();
      return "Download requested.";
    }
  } catch {}
  return "Use your device’s Copy command on the selected text.";
}
