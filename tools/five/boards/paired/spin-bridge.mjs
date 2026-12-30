import { appsCall } from "@fungi.computer/agar/apps";
window.fetchBoardPart = async (digest, index) => {
  const { capabilities } = await connected;
  return capabilities
    .require(appsCall)
    .call(
      "app_0a20b0e02de92b5c7f78b",
      "boardPreview",
      JSON.stringify({ digest, index }),
    );
};
connected
  .then((app) => {
    const seen = new Set();
    function receive({ openRequest: q }) {
      if (
        q?.kind !== "navigate" ||
        !q.requestId ||
        seen.has(q.requestId) ||
        !window.receiveSpinBoard
      )
        return;
      seen.add(q.requestId);
      window.receiveSpinBoard(q.params);
    }
    const current = () => receive(app.context.get());
    const off = app.context.subscribe(current);
    window.addEventListener("spin-board-ready", current);
    window.addEventListener(
      "pagehide",
      () => {
        off();
        window.removeEventListener("spin-board-ready", current);
      },
      { once: true },
    );
    current();
  })
  .catch(() => {});

import { openApp, appsOpen } from "@fungi.computer/agar/apps";
window.returnToShare = async (key, value) => {
  const { capabilities } = await connected;
  await openApp(capabilities, {
    appId: "app_0a20b0e02de92b5c7f78b",
    intent: { kind: "navigate", params: [{ key, value }] },
  });
};
connected
  .then(({ capabilities }) => {
    if (capabilities.has(appsOpen)) {
      window.shareRouteAvailable = true;
      window.dispatchEvent(new Event("share-route-ready"));
    }
  })
  .catch(() => {});
