import { openApp, appsOpen } from "@fungi.computer/agar/apps";
window.openSpinBoard = async (ids, mode) => {
  const { capabilities } = await connected;
  return openApp(capabilities, {
    appId: "app_a54ee76129f9484abe238",
    intent: {
      kind: "navigate",
      params: [
        { key: "board", value: ids.join(",") },
        { key: "mode", value: mode },
      ],
    },
  });
};
connected
  .then(({ capabilities }) => {
    if (capabilities.has(appsOpen)) {
      window.spinRouteAvailable = true;
      window.dispatchEvent(new Event("spin-route-ready"));
    }
  })
  .catch(() => {});

connected
  .then((app) => {
    const seen = new Set();
    const receive = () => {
      const q = app.context.get().openRequest;
      if (
        q?.kind !== "navigate" ||
        !q.requestId ||
        seen.has(q.requestId) ||
        !window.receiveShareBoard
      )
        return;
      seen.add(q.requestId);
      window.receiveShareBoard(q.params);
    };
    const off = app.context.subscribe(receive);
    window.addEventListener("share-board-ready", receive);
    window.addEventListener(
      "pagehide",
      () => {
        off();
        window.removeEventListener("share-board-ready", receive);
      },
      { once: true },
    );
    receive();
  })
  .catch(() => {});
