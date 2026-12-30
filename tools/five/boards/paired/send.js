const routes = get("routes");
const ready = () => {
  routes.hidden = !window.spinRouteAvailable;
};
window.addEventListener("spin-route-ready", ready);
ready();
for (const mode of ["wheel", "slots"]) {
  const button = get("open-" + mode);
  button.onclick = async () => {
    if (working || ids.length < 2) return;
    const ticket = generation;
    working = true;
    try {
      const board = check(ids, mode === "slots");
      await window.openSpinBoard(
        board.pieces.map((x) => x.id),
        mode,
      );
      if (panel.open && ticket === generation)
        say("Review the choices in Spin.", "open-" + mode);
    } catch {
      if (panel.open && ticket === generation)
        say(
          "Spin could not open here. Save the board to open it in Spin.",
          "open-" + mode,
        );
    } finally {
      working = false;
    }
  };
}
