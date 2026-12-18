import { uiDate } from './labels.js';
// Rene hjelpere for kortet "Event rewards" på Library. Testes i test/events.test.mjs.
// Spillspesifikt (valutanavn) ligger i spillmodulen: gameModule(id).events i src/games/.
// Lagret form per spill: se electron/events.cjs (manual, claimed, rewards). Rensingen er delt med main.cjs.
import events from '../electron/events.cjs';

export const cleanEvents = events.cleanEvents;
export const applyEvents = events.applyEvents;

const MAX_NAME = events.MAX_NAME;
const MAX_REWARD = events.MAX_REWARD;
const DAY = 86_400_000;

// Leser en hentet eventliste (fra electron/event-feed.cjs, eller en gammel cache): ugyldige rader forsvinner.
// Resultatet har alltid { id, game, name, end, reward: null, manual: false }; kilden har ingen beløp.
export function parse(raw, game = 'genshin') {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const e of raw) {
    if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !e.id || seen.has(e.id)) continue;
    const name = typeof e.name === 'string' ? e.name.trim().slice(0, MAX_NAME) : '';
    if (!name || !Number.isFinite(e.end) || e.end <= 0) continue;
    seen.add(e.id);
    out.push({ id: e.id, game, name, end: e.end, reward: null, manual: false });
  }
  return out;
}

// Hentede events + brukerens egne for ett spill, med belønning og avhaking lagt på.
export function build(game, feed, user) {
  const v = cleanEvents(user);
  const claimed = new Set(v.claimed);
  const fetched = parse(feed, game).map((e) => ({ ...e, reward: v.rewards[e.id] ?? null }));
  const mine = v.manual.map((e) => ({ id: e.id, game, name: e.name, end: e.end, reward: e.reward, manual: true }));
  return [...fetched, ...mine].map((e) => ({ ...e, claimed: claimed.has(e.id) }));
}

// Åpne events: slutter etter nå. Ferdige skjules.
export const open = (list, now = Date.now()) => (Array.isArray(list) ? list : []).filter((e) => e && e.end > now);

// Den som slutter først kommer først; lik sluttid sorteres på navn så rekkefølgen er stabil.
export const sortByEnd = (list) => [...list].sort((a, b) => a.end - b.end || String(a.name).localeCompare(String(b.name)));

// Premiumvaluta som fortsatt kan hentes: bare events med kjent beløp som ikke er avhaket.
export const remainingReward = (list) => (list || []).reduce((n, e) => (!e.claimed && Number.isFinite(e.reward) ? n + e.reward : n), 0);

// Hvor mye som går tapt hvis man ikke gjør noe de neste `days` dagene.
export const atStake = (list, now, days = 7) => remainingReward(open(list, now).filter((e) => e.end <= now + days * DAY));

// Fast tekst, aldri nedtelling: "Ends Fri 04:00" innen en uke, ellers "Ends 26 Jan 07:00".
// Sluttider som 03:59:59 rundes til nærmeste minutt (04:00). timeZone er valgfri (tester bruker 'UTC').
export function endLabel(end, now = Date.now(), timeZone) {
  if (!Number.isFinite(end)) return '';
  const t = Math.round(end / 60_000) * 60_000;
  const near = t - now < 7 * DAY;
  const d = new Date(t);
  const day = uiDate(d, near ? { weekday: 'short', timeZone } : { day: 'numeric', month: 'short', timeZone });
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone });
  return `Ends ${day} ${time}`;
}

// Neste lagrede verdi for ett spill (brukes av kortet; main.cjs rensker det samme).
const next = (user) => cleanEvents(user);

export function toggleClaimed(user, id) {
  const v = next(user);
  const claimed = v.claimed.includes(id) ? v.claimed.filter((x) => x !== id) : [...v.claimed, id];
  return cleanEvents({ ...v, claimed });
}

// Belønning på et hentet event, eller på et manuelt. Tomt eller ugyldig fjerner beløpet.
export function setReward(user, id, amount) {
  const v = next(user);
  const n = typeof amount === 'string' && amount.trim() !== '' ? Number(amount) : amount;
  const ok = Number.isInteger(n) && n >= 0 && n <= MAX_REWARD;
  if (v.manual.some((e) => e.id === id)) {
    return cleanEvents({ ...v, manual: v.manual.map((e) => (e.id === id ? { ...e, reward: ok ? n : 0 } : e)) });
  }
  const rewards = { ...v.rewards };
  if (ok) rewards[id] = n;
  else delete rewards[id];
  return cleanEvents({ ...v, rewards });
}

// Nytt manuelt event. Ugyldig navn, dato eller beløp gir null (ingenting endres).
export function addManual(user, { name, end, reward }, now = Date.now()) {
  const v = next(user);
  const clean = typeof name === 'string' ? name.trim() : '';
  const amount = typeof reward === 'string' && reward.trim() !== '' ? Number(reward) : reward;
  if (!clean || !Number.isFinite(end) || !Number.isInteger(amount) || amount < 0 || amount > MAX_REWARD) return null;
  let id = `m-${now.toString(36)}`;
  for (let i = 2; v.manual.some((e) => e.id === id); i++) id = `m-${now.toString(36)}-${i}`;
  const out = cleanEvents({ ...v, manual: [...v.manual, { id, name: clean, end, reward: amount }] });
  return out.manual.some((e) => e.id === id) ? out : null; // null når grensen for manuelle events er nådd
}

export function removeManual(user, id) {
  const v = next(user);
  return cleanEvents({ ...v, manual: v.manual.filter((e) => e.id !== id), claimed: v.claimed.filter((x) => x !== id) });
}

// Dato fra <input type="date"> + klokkeslett fra <input type="time"> (lokal tid) til millisekunder, eller null.
export function localEnd(date, time = '23:59') {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
  const t = /^(\d{2}):(\d{2})$/.exec(time || '');
  if (!m || !t) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +t[1], +t[2]);
  return d.getMonth() === +m[2] - 1 ? d.getTime() : null; // 31. februar gir null
}
