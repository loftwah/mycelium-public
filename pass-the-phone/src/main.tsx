import { attach } from "./export.js";
import { connectApp } from "@fungi.computer/agar-browser";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";

const root = document.getElementById("app");
if (!root) throw new Error("App mount is missing.");
createRoot(root).render(<App />);
// An unavailable parent must never block the local game.
if (window.parent !== window) {
  connectApp({ host: "parent" })
    .then((session) => {
      attach(session);
      window.addEventListener("pagehide", () => session.dispose(), {
        once: true,
      });
    })
    .catch(() =>
      console.warn("Host session unavailable. Local games still work."),
    );
}
