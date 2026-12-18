// "How you play": fordeling av korte, vanlige og lange økter de siste ukene.
const MIN = 60_000;
const DAY = 86_400_000;
export const SHORT_MAX = 20 * MIN; // under dette = innsjekk
export const LONG_MIN = 90 * MIN; // over dette = dyp økt (nøyaktig 90 min er fortsatt vanlig)
const MIN_HALF = 3; // minst så mange økter i hver halvdel før vi sier noe om trend
const SHIFT = 0.15; // endring i andel (prosentpoeng/100) som teller som trend

const bucket = (len) => (len < SHORT_MAX ? 'short' : len > LONG_MIN ? 'long' : 'normal');

export function median(lengths) {
  const a = (lengths || []).filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return 0;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

// Deler økter i kategorier. Økter uten slutt (pågår) og ugyldige økter ignoreres.
function split(list) {
  const n = { short: 0, normal: 0, long: 0 };
  for (const len of list) n[bucket(len)]++;
  const total = list.length;
  const share = (k) => (total ? n[k] / total : 0);
  return { n, total, short: share('short'), normal: share('normal'), long: share('long') };
}

// Økter som ligger i vinduet [now - weeks, now], rangert etter starttid (en økt som starter før kanten hører ikke med).
function inWindow(sessions, now, weeks) {
  const from = now - weeks * 7 * DAY;
  return (sessions || [])
    .filter((s) => s && Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start && s.start >= from && s.start <= now)
    .map((s) => ({ start: s.start, len: s.end - s.start }));
}

// Trend: første halvdel mot siste halvdel av vinduet. null hvis for lite data.
export function trend(first, last) {
  if (first.total < MIN_HALF || last.total < MIN_HALF) return null;
  const dShort = last.short - first.short;
  const dLong = last.long - first.long;
  if (dShort >= SHIFT) return last.short >= 0.5 ? 'Mostly dailies now' : 'More check-ins';
  if (dLong >= SHIFT) return 'More deep dives';
  if (dShort <= -SHIFT) return 'Longer sessions';
  if (dLong <= -SHIFT) return 'Fewer deep dives';
  return 'Steady';
}

export function mix(sessions, now = Date.now(), weeks = 12) {
  const win = inWindow(sessions, now, weeks);
  const mid = now - (weeks / 2) * 7 * DAY;
  const all = split(win.map((s) => s.len));
  const a = split(win.filter((s) => s.start < mid).map((s) => s.len));
  const b = split(win.filter((s) => s.start >= mid).map((s) => s.len));
  return { ...all, median: median(win.map((s) => s.len)), trend: trend(a, b) };
}
