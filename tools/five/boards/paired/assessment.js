// Each record digest covers the entire installed row, including the revision,
// thumbnail and review context. Never fall back to an ID or a similar title.
function mountSavedAssessment(parent, item) {
  if (
    item.live ||
    item.hiddenFromGallery ||
    !Object.hasOwn(savedAssessments.rows, item.record)
  )
    return;
  const { labels, rows } = savedAssessments;
  const [score, placement, fix, date, rubric] = rows[item.record];
  const panel = node(parent, "details");
  panel.dataset.savedAssessment = "";
  node(panel, "summary", "Clef review");
  const intro = node(
    panel,
    "p",
    "Clef-flash rated the first impression in a social feed ",
  );
  node(intro, "strong", score.toFixed(2) + " / 4");
  intro.append(". Suggested placement: " + labels[placement] + ".");
  node(
    panel,
    "p",
    labels[fix] + ". The saved assessment has no confidence estimate.",
  );
  const snapshot = node(panel, "p", "Review snapshot ");
  node(snapshot, "time", labels[date].slice(0, 10) + " UTC").dateTime =
    labels[date];
  snapshot.append(" · " + labels[rubric] + ".");
  const source = node(panel, "p", "Source revision ");
  node(source, "code", item.revision.slice(0, 12)).title = item.revision;
}
