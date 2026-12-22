// Spec 66. Compare runs from one mode and cycle. Only the configured list defines rank order.
function depthOf(depth) {
  if (depth?.floor != null) return depth.floor * 10 + depth.chamber;
  return depth?.stage ?? depth?.act ?? -1;
}

export function bestRun(runs, ranks = []) {
  const rankOf = rank => {
    const index = ranks.indexOf(rank);
    return index < 0 ? -1 : ranks.length - index;
  };
  const compare = (a, b) => (a.stars ?? -1) - (b.stars ?? -1)
    || rankOf(a.rank) - rankOf(b.rank)
    || (a.score ?? -1) - (b.score ?? -1)
    || depthOf(a.depth) - depthOf(b.depth)
    || a.at - b.at;

  let best = null;
  let latestUnsure = null;
  for (const run of runs) {
    if (run.sure === false) {
      if (!latestUnsure || run.at > latestUnsure.at) latestUnsure = run;
    } else if (!best || compare(run, best) > 0) {
      best = run;
    }
  }
  return best ?? latestUnsure;
}

const validScore = n => Number.isInteger(n) && n >= 0 && n <= 99_999_999;

export function scoreText(n) {
  return validScore(n) ? n.toLocaleString('en-US') : 'Unknown';
}

export function changeText(n) {
  if (!Number.isInteger(n) || !validScore(Math.abs(n))) return '';
  if (n === 0) return 'Same as last cycle';
  return scoreText(Math.abs(n)) + (n > 0 ? ' more' : ' less') + ' than last cycle';
}
