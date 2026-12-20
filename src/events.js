import { uiDate } from './labels.js';
// Rene hjelpere for kortet "Event rewards" på Library. Testes i test/events.test.mjs.
// Spillspesifikt (valutanavn) ligger i spillmodulen: gameModule(id).events i src/games/.
// Lagret form per spill: se electron/events.cjs (manual, claimed, rewards). Rensingen er delt med main.cjs.
import events from '../electron/events.cjs';

export const cleanEvents = events.cleanEvents;
export const applyEvents = events.applyEvents;

const isId = events.isId;
const MAX_NAME = events.MAX_NAME;
const MAX_REWARD = events.MAX_REWARD;
const MAX_IDS = events.MAX_IDS;
const cleanDeadline = events.cleanDeadline;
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

// Hentede events + brukerens egne for ett spill, med belønning, avhaking og frister (claim, shop, left) lagt på.
// Frister er null til brukeren har lagt dem inn. Events kilden har sluppet, men som har lagrede frister, kommer med til siste frist.
export function build(game, feed, user, now = Date.now()) {
  const v = cleanEvents(user, now);
  const claimed = new Set(v.claimed);
  const dl = (id) => ({ claim: v.deadlines[id]?.claim ?? null, shop: v.deadlines[id]?.shop ?? null, left: v.deadlines[id]?.left ?? null });
  const fetched = parse(feed, game).map((e) => ({ ...e, reward: v.rewards[e.id] ?? null }));
  const mine = v.manual.map((e) => ({ id: e.id, game, name: e.name, end: e.end, reward: e.reward, manual: true }));
  const known = new Set([...fetched, ...mine].map((e) => e.id));
  const stored = Object.entries(v.deadlines).filter(([id]) => !known.has(id))
    .map(([id, d]) => ({ id, game, name: d.name, end: d.end, reward: v.rewards[id] ?? null, manual: false }));
  return [...fetched, ...mine, ...stored].map((e) => ({ ...e, ...dl(e.id), claimed: claimed.has(e.id) }));
}

// Åpne events: slutter etter nå. Ferdige skjules.
export const open = (list, now = Date.now()) => (Array.isArray(list) ? list : []).filter((e) => e && e.end > now);

// Den som slutter først kommer først; lik sluttid sorteres på navn så rekkefølgen er stabil.
export const sortByEnd = (list) => [...list].sort((a, b) => a.end - b.end || String(a.name).localeCompare(String(b.name)));

// Events der belønningen fortsatt kan hentes: fasen er play eller claim.
export const claimable = (list, now = Date.now()) => (Array.isArray(list) ? list : []).filter((e) => rewardAction(e || {}, now) !== null);

// Premiumvaluta som fortsatt kan hentes: bare events med kjent beløp som ikke er avhaket.
export const remainingReward = (list) => (list || []).reduce((n, e) => (!e.claimed && Number.isFinite(e.reward) ? n + e.reward : n), 0);

// Hvor mye som går tapt hvis man ikke gjør noe de neste `days` dagene.
// Frist for belønningen er claim når den er satt, ellers end.
export const atStake = (list, now, days = 7) => remainingReward((Array.isArray(list) ? list : []).filter((e) => {
  const by = Number.isFinite(e?.claim) ? e.claim : e?.end;
  return by > now && by <= now + days * DAY;
}));

// Fast tekst, aldri nedtelling: "Fri 04:00" innen en uke, ellers "26 Jan 07:00"; "Unknown" når fristen ikke er lagt inn.
// Tider som 03:59:59 rundes til nærmeste minutt (04:00). timeZone er valgfri (tester bruker 'UTC').
export function deadlineLabel(ms, now = Date.now(), timeZone) {
  if (!Number.isFinite(ms)) return 'Unknown';
  const t = Math.round(ms / 60_000) * 60_000;
  const near = t - now < 7 * DAY;
  const d = new Date(t);
  const day = uiDate(d, near ? { weekday: 'short', timeZone } : { day: 'numeric', month: 'short', timeZone });
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone });
  return `${day} ${time}`;
}

// "Ends Fri 04:00" (tom streng når sluttiden mangler).
export const endLabel = (end, now = Date.now(), timeZone) => (Number.isFinite(end) ? `Ends ${deadlineLabel(end, now, timeZone)}` : '');

// Neste handling for ett event (idé 136): én av fire faser, i denne rekkefølgen. Grensene er eksklusive for fristen:
// ved nøyaktig end, claim eller shop er den fasen over.
//   play   now < end og ikke hentet
//   claim  end <= now < claim, claim er satt og ikke hentet
//   shop   shop er satt, now < shop og valuta igjen er Yes
//   check  shop er satt, now < shop og valuta igjen er ukjent (en detalj, ikke en handling)
//   none   alt annet
// by er fristen for fasen (ms), eller null for none.
export function nextAction(event, now = Date.now()) {
  const e = event || {};
  const set = (x) => Number.isFinite(x);
  const reward = rewardAction(e, now);
  const shopOpen = set(e.shop) && now < e.shop;
  // Maya M30: en butikk med kjent valuta igjen vinner når den stenger tidligere enn play eller claim. Lik frist: play/claim som før.
  if (shopOpen && e.left === 'yes' && (!reward || e.shop < reward.by)) return { stage: 'shop', by: e.shop };
  if (reward) return reward;
  if (shopOpen && e.left !== 'no') return { stage: 'check', by: e.shop };
  return { stage: 'none', by: null };
}

// Play eller claim alene (uten butikken): brukes av claimable, så beløpet på spill ikke forsvinner når butikken stenger først.
function rewardAction(e, now) {
  const set = (x) => Number.isFinite(x);
  if (set(e.end) && now < e.end && !e.claimed) return { stage: 'play', by: e.end };
  if (set(e.end) && set(e.claim) && e.end <= now && now < e.claim && !e.claimed) return { stage: 'claim', by: e.claim };
  return null;
}

// Siste frist (ms): den seneste av end, claim og shop.
export const lastDeadline = (e) => Math.max(e.end, Number.isFinite(e.claim) ? e.claim : 0, Number.isFinite(e.shop) ? e.shop : 0);

// Events som vises: de som har en frist igjen.
export const listed = (list, now = Date.now()) => (Array.isArray(list) ? list : []).filter((e) => e && Number.isFinite(e.end) && lastDeadline(e) > now);

// Sortert: events du kan gjøre noe med (play, claim, shop) først, så "check" (butikk uten kjent valuta), så events uten fase.
// Innen hver gruppe på fristen for fasen (uten fase: siste frist), så slutt, så navn. Slik skjuler ikke avsluttede events med bare en butikkfrist et live event.
const RANK = { play: 0, claim: 0, shop: 0, check: 1, none: 2 };
export function sortByNext(list, now = Date.now()) {
  const next = (e) => nextAction(e, now);
  const by = (e) => next(e).by ?? lastDeadline(e);
  return [...list].sort((a, b) => RANK[next(a).stage] - RANK[next(b).stage] || by(a) - by(b) || a.end - b.end || String(a.name).localeCompare(String(b.name)));
}

// Hvor mange rader kortet viser: de første `limit`, eller alle når brukeren har åpnet resten.
export function visibleEvents(list, expanded, limit = 6) {
  const all = Array.isArray(list) ? list : [];
  return { shown: expanded ? all : all.slice(0, limit), hidden: expanded ? 0 : Math.max(0, all.length - limit) };
}

// Tekst for fasen i kortet: "Play by Sat 03:59", "Claim by ...", "Shop closes ...". Uten fase: "Ended ..." (eller "Play by" mens eventet fortsatt går).
export function stageText(event, now = Date.now(), timeZone) {
  const { stage, by } = nextAction(event, now);
  const at = (ms) => deadlineLabel(ms, now, timeZone);
  if (stage === 'play') return `Play by ${at(by)}`;
  if (stage === 'claim') return `Claim by ${at(by)}`;
  if (stage === 'shop' || stage === 'check') return `Shop closes ${at(by)}`;
  return event.end > now ? `Play by ${at(event.end)}` : `Ended ${at(event.end)}`;
}

// Neste lagrede verdi for ett spill (brukes av kortet; main.cjs rensker det samme).
const next = (user, now) => cleanEvents(user, now);

export function toggleClaimed(user, id, now = Date.now()) {
  const v = next(user, now);
  const claimed = v.claimed.includes(id) ? v.claimed.filter((x) => x !== id) : [...v.claimed, id];
  return cleanEvents({ ...v, claimed }, now);
}

// Belønning på et hentet event, eller på et manuelt. Tomt eller ugyldig fjerner beløpet.
export function setReward(user, id, amount, now = Date.now()) {
  const v = next(user, now);
  const n = typeof amount === 'string' && amount.trim() !== '' ? Number(amount) : amount;
  const ok = Number.isInteger(n) && n >= 0 && n <= MAX_REWARD;
  if (v.manual.some((e) => e.id === id)) {
    return cleanEvents({ ...v, manual: v.manual.map((e) => (e.id === id ? { ...e, reward: ok ? n : 0 } : e)) }, now);
  }
  const rewards = { ...v.rewards };
  if (ok) rewards[id] = n;
  else delete rewards[id];
  return cleanEvents({ ...v, rewards }, now);
}

// Nytt manuelt event. Ugyldig navn, dato eller beløp gir null (ingenting endres).
export function addManual(user, { name, end, reward }, now = Date.now()) {
  const v = next(user, now);
  const clean = typeof name === 'string' ? name.trim() : '';
  const amount = typeof reward === 'string' && reward.trim() !== '' ? Number(reward) : reward;
  if (!clean || !Number.isFinite(end) || !Number.isInteger(amount) || amount < 0 || amount > MAX_REWARD) return null;
  let id = `m-${now.toString(36)}`;
  for (let i = 2; v.manual.some((e) => e.id === id); i++) id = `m-${now.toString(36)}-${i}`;
  const out = cleanEvents({ ...v, manual: [...v.manual, { id, name: clean, end, reward: amount }] }, now);
  return out.manual.some((e) => e.id === id) ? out : null; // null når grensen for manuelle events er nådd
}

export function removeManual(user, id, now = Date.now()) {
  const v = next(user, now);
  const deadlines = { ...v.deadlines };
  delete deadlines[id];
  return cleanEvents({ ...v, manual: v.manual.filter((e) => e.id !== id), claimed: v.claimed.filter((x) => x !== id), deadlines }, now);
}

// Claim- eller shop-frist på et event (ms), eller null for å fjerne den. Ugyldig verdi gir null og ingenting endres.
// event = { id, name, end }: name og end lagres med, så et hentet event overlever til siste frist.
export function setDeadline(user, event, kind, ms, now = Date.now()) {
  if (!event || !isId(event.id) || !['claim', 'shop'].includes(kind)) return null;
  if (ms !== null && !(Number.isFinite(ms) && ms > 0)) return null;
  const v = next(user, now);
  const cur = v.deadlines[event.id] || { name: event.name, end: event.end };
  const d = { ...cur, name: event.name, end: event.end };
  if (ms === null) delete d[kind]; else d[kind] = ms;
  return withDeadline(v, event.id, d, now);
}

// Er det valuta igjen? 'yes', 'no' eller null (ukjent).
export function setLeft(user, event, left, now = Date.now()) {
  if (!event || !isId(event.id) || ![null, 'yes', 'no'].includes(left)) return null;
  const v = next(user, now);
  const d = { ...(v.deadlines[event.id] || {}), name: event.name, end: event.end };
  if (left === null) delete d.left; else d.left = left;
  return withDeadline(v, event.id, d, now);
}

// Lagrer fristen for id. Er grensen (MAX_IDS) nådd, frigjøres plassen til den eldste fristen som allerede er over;
// finnes ingen slik, gir den null (lagringen avvises tydelig i stedet for at den nye fristen forsvinner i stillhet).
function withDeadline(v, id, d, now) {
  const want = cleanDeadline(d, now);
  let deadlines = { ...v.deadlines, [id]: d };
  if (want && !v.deadlines[id] && Object.keys(v.deadlines).length >= MAX_IDS) {
    const over = Object.entries(v.deadlines).filter(([, x]) => lastDeadline(x) <= now).sort((a, b) => lastDeadline(a[1]) - lastDeadline(b[1]));
    if (!over.length) return null;
    const { [over[0][0]]: _gone, ...rest } = v.deadlines;
    deadlines = { ...rest, [id]: d };
  }
  const out = cleanEvents({ ...v, deadlines }, now);
  return !want || out.deadlines[id] ? out : null;
}

// Dato fra <input type="date"> + klokkeslett fra <input type="time"> (lokal tid) til millisekunder, eller null.
export function localEnd(date, time = '23:59') {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
  const t = /^(\d{2}):(\d{2})$/.exec(time || '');
  if (!m || !t) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +t[1], +t[2]);
  // 31. februar gir null, og et klokkeslett som ikke finnes (sommertid: 02:30 når klokka hopper fra 02:00 til 03:00) gir også null.
  return d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] && d.getHours() === +t[1] && d.getMinutes() === +t[2] ? d.getTime() : null;
}

const pad2 = (n) => String(n).padStart(2, '0');

// Dato og klokkeslett (lokal tid) for et lagret tidspunkt, i formatet <input type="date"> og <input type="time"> bruker.
// Ukjent tidspunkt gir tom dato og 04:00.
export function localParts(ms) {
  if (!Number.isFinite(ms)) return { date: '', time: '04:00' };
  const d = new Date(ms);
  return { date: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`, time: `${pad2(d.getHours())}:${pad2(d.getMinutes())}` };
}

// Tidspunkt for et dato/tid-felt. Er feltene uendret fra det som er utledet av det lagrede tidspunktet, beholdes det lagrede
// (ellers flyttes en frist i den doble timen ved sommertid-slutt til første forekomst). Ellers tolkes feltene som vanlig (localEnd).
export function inputEnd(stored, date, time) {
  if (!date) return null;
  if (Number.isFinite(stored)) {
    const p = localParts(stored);
    if (p.date === date && p.time === time) return stored;
  }
  return localEnd(date, time);
}

// Frister som vises på en rad (idé 219, Maya M50): én del per kjent frist som ligger fram i tid, i tidsrekkefølge.
// Ukjent claim eller shop gir ingen del og gjettes aldri. Uten noen del: én stage-del med stageText. soon = innen 72 timer (inklusive).
export const SOON = 3 * DAY;
export function deadlineParts(event, now = Date.now(), timeZone) {
  const e = event && typeof event === 'object' ? event : {};
  const set = (x) => Number.isFinite(x);
  const at = (ms) => deadlineLabel(ms, now, timeZone);
  const part = (kind, ms, label) => ({ kind, at: ms, text: `${label} ${at(ms)}`, soon: ms - now <= SOON });
  const parts = [];
  if (set(e.end) && e.end > now && !e.claimed) parts.push(part('play', e.end, 'Play by'));
  if (set(e.claim) && e.claim > now && !e.claimed) parts.push(part('claim', e.claim, 'Claim by'));
  if (set(e.shop) && e.shop > now && e.left !== 'no') parts.push(part('shop', e.shop, 'Shop closes'));
  if (parts.length) return parts.sort((a, b) => a.at - b.at);
  return [{ kind: 'stage', at: set(e.end) ? e.end : null, text: set(e.end) ? stageText(e, now, timeZone) : '', soon: false }];
}

// Knappen på raden: Atlas sender aldri input til et spill, så den merker bare belønningen som hentet i Atlas.
export const markText = (claimed) => (claimed ? 'Marked claimed' : 'Mark claimed');
