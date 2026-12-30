import { postcardForm } from "./postcard-form.ts";
import { postageStyle } from "./postage.ts";
import { mount } from "./editor.ts";
import original from "./original.css";
import { upload } from "../postcard-client.mjs";

function pngBlob(value) {
  const bytes = Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: "image/png" });
}
export function compose(root, call, handle, invite, signal, remember) {
  const host = document.createElement("div");
  host.dataset.composer = "";
  host.dataset.theme =
    document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  host.style.cssText = "display:block;width:100%;min-width:0";
  const view = host.attachShadow({ mode: "open" });
  const template = document.createElement("template");
  // All generated HTML is from the original pinned form. User content stays in form controls.
  template.innerHTML = postcardForm("", ".", "", "", true);
  template.content.querySelector("script")?.remove();
  const main = document.createElement("main");
  main.append(template.content);
  const style = document.createElement("style");
  style.textContent =
    postageStyle +
    original +
    " main{padding:16px;max-width:100%;color:var(--fg);background:var(--bg)}";
  view.append(style, main);
  root.append(host);
  const query = (s) => view.querySelector(s);
  query("input[name=code]").closest("label").remove();
  query("#postcard-code-hint").textContent =
    "Your Oyster membership lets you send this postcard for review.";
  query(
    ".postcard-consent input[name=consent]",
  ).nextElementSibling.textContent =
    "I have permission to share the finished postcard with the owner and other members.";
  const help = view.querySelectorAll(".postcard-help p");
  help[0].textContent =
    "The original photo stays on this device. The owner receives your finished postcard, message and optional alias. If the owner shows it in the guestbook or features it, other members can view and save it.";
  help[1].textContent =
    "To keep a copy without sending it, open the preview and choose Download PNG.";
  query(".postcard-preview-link").onclick = (e) => {
    e.preventDefault();
    query("#postcard-message").focus();
  };
  const solid = query("[data-postcard-solid]");
  solid.hidden = false;
  solid.onclick = () =>
    solid.setAttribute(
      "aria-pressed",
      String(host.toggleAttribute("data-book-solid")),
    );
  const save = async (name, url) =>
    window.saveToHost(name, pngBlob(url.split(",")[1]));
  const send = async ({ caption, author, consent, png }, timeout) => {
    try {
      const receipt = await upload(
        call,
        { handle, invite, caption, author, consent },
        pngBlob(png),
        AbortSignal.any([timeout, signal]),
        () => {},
        () => {},
      );
      remember(receipt.operationId);
      return Response.json(receipt);
    } catch (error) {
      if (error.operationId) {
        remember(error.operationId);
        return Response.json({
          outcome: "unknown",
          id: error.operationId,
          message: "Check this reference under Check a postcard submission.",
        });
      }
      if (error.status >= 400 && error.status < 500)
        return Response.json(
          { error: error.friendly },
          { status: error.status },
        );
      throw error;
    }
  };
  mount(view, send, save, signal);
}
