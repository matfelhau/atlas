const PER_MONTH = 4, MAX_RANGE_DAYS = 31, BACK_DAYS = 7, MAX_TRIPS = 60, MAX_REST = 400;
const list = v => Array.isArray(v) ? v : [];
// Date-only arithmetic uses UTC so every calendar step has the same length.
const DAY = 86400000;
const valid = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const span = (a, b) => (Date.parse(b) - Date.parse(a)) / DAY + 1;
const range = (a, b) => valid(a) && valid(b) && a <= b && span(a,b) <= MAX_RANGE_DAYS;
function localDay(now) {
  const d = new Date(now);
  return [d.getFullYear(), d.getMonth()+1, d.getDate()].map(n => String(n).padStart(2,'0')).join('-');
}

// keepInactive: ved skriving beholdes lagrede perioder for fjernede spill (de kommer tilbake når spillet legges til igjen).
function cleanBreaks(value, gameIds, keepInactive = false) {
  const rest = [...new Set(list(value?.rest).filter(valid))].sort().slice(-MAX_REST);
  const ids = new Set(gameIds);
  const trips = [];
  // MAX_TRIPS begrenser bare nye tillegg (applyBreaks); lagrede perioder kuttes aldri her.
  for (const t of list(value?.trips)) {
    if (typeof t?.id !== 'string' || !t.id.trim() || trips.some(x => x.id === t.id)) continue;
    const isHidden = t.game !== null && !ids.has(t.game);
    if (isHidden && !(keepInactive && typeof t.game === 'string')) continue;
    const name = typeof t.name === 'string' ? t.name.trim() : '';
    if (!name || name.length > 40 || !range(t.from, t.to)) continue;
    trips.push({ id: t.id, name, from: t.from, to: t.to, game: t.game });
  }
  return { rest, trips };
}

function restSet(breaks, gameId = null) {
  const days = new Set(list(breaks?.rest).filter(valid));
  for (const t of list(breaks?.trips)) {
    if (!t || (t.game !== null && t.game !== gameId) || !range(t.from,t.to)) continue;
    for (let d = Date.parse(t.from); d <= Date.parse(t.to); d += DAY) days.add(new Date(d).toISOString().slice(0,10));
  }
  return days;
}

function usedInMonth(breaks, month) {
  return list(breaks?.rest).filter(d => valid(d) && d.startsWith(month + '-')).length;
}

function canRestToday(breaks, today, playedToday) {
  const reason = restSet(breaks).has(today) ? 'already' :
    usedInMonth(breaks, today.slice(0,7)) >= PER_MONTH ? 'used' : playedToday ? 'played' : null;
  return { ok: !reason, reason };
}

// Same rule for main (which rejects) and the UI (which must not offer): any real session today counts,
// also one for a hidden game, and so does anything running now.
function playedToday(sessions, running, now) {
  const start = new Date(now).setHours(0, 0, 0, 0);
  return running > 0 || list(sessions).some(s => s.start <= now && s.end > start && s.end > s.start);
}

function rangeError({ from, to }, today) {
  if (!valid(from) || !valid(to) || to < today) return 'Pick an end date that is today or later.';
  if (to < from) return 'Pick an end date on or after the start.';
  if (span(from,to) > MAX_RANGE_DAYS) return 'Time off can be at most 31 days.';
  if (span(from,today) > BACK_DAYS + 1) return 'The start can be at most 7 days back.';
  return null;
}

function applyBreaks(breaks, gameIds, action, today, playedToday = false) {
  if (!valid(today) || !action || Object.keys(action).length !== 1) return null;
  const b = cleanBreaks(breaks, gameIds, true);
  if (action.rest === 'today' && canRestToday(b, today, playedToday).ok && b.rest.length < MAX_REST) {
    b.rest.push(today);
    b.rest.sort();
  } else if (b.rest.includes(action.unrest)) {
    b.rest.splice(b.rest.indexOf(action.unrest), 1);
  } else if (action.trip && !rangeError(action.trip, today) && cleanBreaks(b, gameIds).trips.length < MAX_TRIPS) {
    let n = 1;
    while (b.trips.some(t => t.id === today + '-' + n)) n++;
    const [trip] = cleanBreaks({ trips: [{ ...action.trip, id: today + '-' + n }] }, gameIds).trips;
    if (!trip) return null;
    b.trips.push(trip);
  } else {
    const i = b.trips.findIndex(t => t.id === action.removeTrip);
    if (i < 0) return null;
    b.trips.splice(i, 1);
  }
  return b;
}

module.exports = { cleanBreaks, restSet, usedInMonth, canRestToday, applyBreaks, playedToday, localDay, rangeError, span,
  PER_MONTH, MAX_RANGE_DAYS, BACK_DAYS, MAX_TRIPS, MAX_REST };
