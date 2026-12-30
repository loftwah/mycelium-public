// The stock adapter uses an asynchronous anchor shim. Await the host response
// before allowing Paperwork to mark the document or page plan as saved.
async function deliverPaperwork(name, data, type = "application/pdf") {
  try {
    await window.saveToHost(
      name,
      data instanceof Blob ? data : new Blob([data], { type }),
    );
  } catch {
    throw Error("Download not confirmed. Your work is still here. Try again.");
  }
}

// A host can permit modals but reject the PDF frame. Remember only an
// enforced refusal of this particular print surface, only in this tab.
let printFrameBlocked = false;
const printAdvice =
  "This workspace blocked the print dialog. Save the PDF and print it from your device.";
function mountPrintFrame(frame) {
  if (printFrameBlocked) return;
  const denied = (event) => {
    if (
      event.disposition !== "enforce" ||
      event.effectiveDirective !== "frame-src" ||
      (event.blockedURI && !event.blockedURI.startsWith("blob")) ||
      !frame.isConnected ||
      frame !== document.getElementById("print-frame")
    )
      return;
    printFrameBlocked = true;
    frame.remove();
    const message = document.getElementById("print-advice");
    if (message) message.textContent = printAdvice;
    const state = document.getElementById("document-state");
    if (state.dataset.state === "print") state.title = printAdvice;
    cleanup();
  };
  const cleanup = () =>
    document.removeEventListener("securitypolicyviolation", denied);
  document.addEventListener("securitypolicyviolation", denied);
  setTimeout(cleanup, 5000);
  document.body.append(frame);
}

function attachPaperworkPreview(link, name, data, count, showCopy) {
  link.setAttribute("aria-haspopup", "dialog");
  link.onclick = (event) => {
    if (
      !printFrameBlocked &&
      (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    )
      return;
    event.preventDefault();
    if (!link.isConnected || !link.hasAttribute("href")) return;
    const menu = link.closest("[popover]");
    if (menu?.matches(":popover-open")) menu.hidePopover();
    const pages = Array.from({ length: count }, (_, index) => ({
      index,
      masks: [],
    }));
    showCopy(data, pages, name, () => deliverPaperwork(name, data), pages);
  };
}

function offerPrintFile(status, name, data, count, showCopy) {
  const preview = status.querySelector("#print-fallback");
  const advice = document.createElement("span");
  advice.id = "print-advice";
  advice.textContent = printFrameBlocked
    ? printAdvice
    : status.firstChild.textContent;
  status.firstChild.replaceWith(advice);
  attachPaperworkPreview(preview, name, data, count, showCopy);
  const save = document.createElement("button");
  save.className = "status-action";
  save.id = "save-print-file";
  save.type = "button";
  save.textContent = "Save PDF for printing";
  const note = document.createElement("span");
  note.setAttribute("role", "status");
  save.onclick = async () => {
    if (save.disabled || !save.isConnected) return;
    save.disabled = true;
    note.textContent = " Waiting for Oyster…";
    try {
      await deliverPaperwork(name, data);
      note.textContent = " Open the downloaded PDF and choose Print.";
    } catch (error) {
      note.textContent = " " + error.message;
    } finally {
      save.disabled = false;
    }
  };
  status.prepend(save, " ", preview, " ");
  status.append(note);
}

async function downloadPagePlan(dialog, control, download) {
  if (dialog.inert) return;
  const prevent = (event) => event.preventDefault();
  dialog.addEventListener("cancel", prevent);
  dialog.inert = true;
  try {
    await download();
    dialog.close();
  } catch (error) {
    // Preserve the redaction warnings and the preview so the user can retry.
    let note = dialog.querySelector("#copy-delivery-error");
    if (!note) {
      note = document.createElement("p");
      note.id = "copy-delivery-error";
      note.setAttribute("role", "alert");
      control.before(note);
    }
    note.textContent = error.message;
  } finally {
    dialog.inert = false;
    dialog.removeEventListener("cancel", prevent);
    if (dialog.open) control.focus();
  }
}
