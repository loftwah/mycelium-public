// Check one, two and four beats. A syncopated accent can dominate one
// interval while the whole bar still repeats at the underlying tempo.
function pulse(attacks, rate, hop) {
  if (attacks.length < 400) return 0;
  const scores = new Float64Array(402);
  for (let lag = 32; lag <= 400 && lag <= attacks.length / 2; lag++) {
    let xy = 0,
      xx = 0,
      yy = 0;
    for (let i = lag; i < attacks.length; i++) {
      const x = attacks[i],
        y = attacks[i - lag];
      xx += x * x;
      yy += y * y;
      xy += x * y;
    }
    if (xx && yy) scores[lag] = xy / Math.sqrt(xx * yy);
  }
  let best = 0,
    period = 0;
  for (let ticks = 132; ticks <= 400; ticks++) {
    const beat = ticks / 4;
    const single = scores[Math.round(beat)];
    if (single <= 0.17) continue;
    const pair = scores[Math.round(2 * beat)];
    const bar = scores[ticks];
    // Reject a slower multiple when a strong intermediate pulse is present.
    const half = scores[Math.round(beat / 2)];
    const score = single + 0.55 * pair + bar - (half > 0.4 ? 1.2 * half : 0);
    if (score > best || (score === best && Number.isInteger(beat))) {
      best = score;
      period = beat;
    }
  }
  return period ? Math.round((60 * rate) / (hop * period)) : 0;
}
