import type { AppRoot } from "@fungi.computer/agar";
import { connectApp } from "@fungi.computer/agar-browser";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";

const root = document.getElementById("app");
if (!root) throw new Error("App mount is missing.");
let host: AppRoot | undefined;
createRoot(root).render(<App getHost={() => host} />);
// An unavailable parent must never block the local draw.
if (window.parent !== window) {
  connectApp({ host: "parent" })
    .then((session) => {
      host = session;
      window.addEventListener(
        "pagehide",
        () => {
          host = undefined;
          session.dispose();
        },
        {
          once: true,
        },
      );
    })
    .catch(() =>
      console.warn("Host session unavailable. Local draws still work."),
    );
}
