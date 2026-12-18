// Version recap (#105) med Event history (#127): rene funksjoner over data Atlas allerede har.
// Alt er avledet, bortsett fra eventarkivet (electron/eventlog.cjs). Testes i test/recap.test.mjs.
// Ukjent er aldri "ikke gjort": et event uten hake er "Not marked", og et ukjent beløp telles ikke med.
import { splitByVersion, versionsFrom } from './versions.js';
import { parseDay } from './time.js';
import eventlog from '../electron/eventlog.cjs';

export const cleanEventLog = eventlog.cleanEventLog;

const inside = (t, v) => Number.isFinite(t) && t >= v.start && t < (v.end ?? Infinity);

// Ferdige versjoner (end <= now), nyeste først. Inneværende og åpne versjoner er ikke med.
export function recapVersions(game, now) {
  return versionsFrom(game, now).filter((v) => v.end !== null && v.end <= now).reverse();
}

// Events som sluttet i versjonen, med andel hakket av og beløp.
function eventsIn(version, list) {
  const rows = (Array.isArray(list) ? list : []).filter((e) => inside(e.end, version));
  rows.sort((a, b) => a.end - b.end || String(a.name).localeCompare(String(b.name)));
  const marked = rows.filter((e) => e.claimed);
  return {
    list: rows.map((e) => ({ id: e.id, name: e.name, end: e.end, reward: Number.isFinite(e.reward) ? e.reward : null, claimed: !!e.claimed })),
    marked: marked.length,
    total: rows.length,
    rewardClaimed: marked.reduce((n, e) => (Number.isFinite(e.reward) ? n + e.reward : n), 0),
    rewardUnknown: marked.filter((e) => !Number.isFinite(e.reward)).length,
  };
}

// Oppsummering av én versjon. sessions: spillets økter. journal, goals, pulls og eventLog: hele lagrede objekter
// (journal på `${spill}:${start}`, de andre på spill-id).
export function recapFor(version, { sessions = [], journal = {}, goals = {}, pulls = {}, eventLog = {} } = {}, gameId) {
  const mine = (Array.isArray(sessions) ? sessions : []).filter((s) => s && s.end > s.start && (!s.game || s.game === gameId));
  const [row] = splitByVersion(mine, [version]);
  const play = { ms: row.ms, days: row.byDay.size, sessions: row.sessions };

  // En økt over grensen teller i begge versjoner, som i splitByVersion.
  const counts = new Map();
  for (const s of mine) {
    if (!(s.end > version.start && s.start < (version.end ?? Infinity))) continue;
    for (const tag of journal?.[`${gameId}:${s.start}`]?.tags || []) counts.set(tag, (counts.get(tag) || 0) + 1);
  }
  const tags = [...counts].map(([tag, n]) => ({ tag, sessions: n })).sort((a, b) => b.sessions - a.sessions || a.tag.localeCompare(b.tag));

  const goalsDone = (Array.isArray(goals?.[gameId]) ? goals[gameId] : [])
    .filter((g) => g && g.status === 'done' && inside(g.doneAt, version))
    .map((g) => ({ id: g.id, title: g.title, doneAt: g.doneAt }))
    .sort((a, b) => a.doneAt - b.doneAt);

  const fiveStars = (Array.isArray(pulls?.[gameId]?.log) ? pulls[gameId].log : [])
    .filter((e) => e && typeof e.date === 'string' && inside(parseDay(e.date), version))
    .map((e) => ({ date: e.date, name: e.name, pity: e.pity, banner: e.banner }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const events = eventsIn(version, eventLog?.[gameId]);
  const empty = !play.sessions && !fiveStars.length && !events.total;
  return { version, empty, play, tags, goalsDone, fiveStars, events };
}

// Andel hakket av per ferdig versjon som har arkiverte events: [{ version, marked, total }], nyeste først, maks `limit`.
// versions: recapVersions(...). list: arkivet for ett spill.
export function eventShares(versions, list, limit = 6) {
  const out = [];
  for (const version of versions || []) {
    const { marked, total } = eventsIn(version, list);
    if (total) out.push({ version, marked, total });
    if (out.length >= limit) break;
  }
  return out;
}
