// Use elapsed time between taps so the first tap has no assumed lead-in.
export function tapTempo(taps, now) {
  const gap = now - taps.at(-1);
  const times = gap >= 250 && gap <= 1500 ? [...taps, now].slice(-9) : [now];
  const bpm = times.length > 1
    ? Math.round(60000 * (times.length - 1) / (now - times[0]))
    : null;
  return { times, bpm };
}

// Audacity label tracks use tab-separated start, end and one line of text.
export function labels(shots) {
  let end = 0;
  return shots.map(({ seconds, direction }, i) => {
    const start = end;
    end += seconds;
    const text = direction.replace(/[\x00-\x1f\x7f]+/g, " ").trim();
    return [start.toFixed(6), end.toFixed(6), (i + 1) + " " + text].join("\t");
  }).join("\n") + "\n";
}
