get("undo-wheel").addEventListener("invite-display", ({ detail }) => {
  if (session || playing || transferring || gesture) return;
  const next = detail.next;
  const mode = next?.check ?? next;
  if (mode && !Object.hasOwn(skins, mode.theme)) return;
  detail.current = {
    theme,
    display: slots ? "slots" : "wheel",
    play: sparkMode ? "spark" : quick ? "quick" : "play",
  };
  if (!next || next.check) return;
  slots = mode.display === "slots";
  quick = mode.play === "quick";
  sparkMode = mode.play === "spark";
  theme = mode.theme;
  spark.reset();
  game = initialMatch();
  applySkin();
  displayLabels();
  show.clear();
  paint(ctx, wheelLabels, angle);
  syncHub();
});
