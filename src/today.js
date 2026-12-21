import { restDays, restsToday } from './breaks.js';
import { shortGame } from './labels.js';
import { comingUp, gameEvents, resetEvents, streak } from './time.js';
import { nextReset } from './checklist.js';
import { summary, fullAt } from './stamina.js';
import { cooldownState, flat } from './cooldowns.js';
import { build, listed, nextAction } from './events.js';
import expiring from '../electron/expiring.cjs';
import visit from '../electron/visit.cjs';
import notify from '../electron/notify.cjs';

// Ren logikk for Home › Today: "Since last time", "Next 24 hours" og streak-varsel (idé 44). Testes i test/today.test.mjs.
// Bruker bare data appen allerede har (økter, bannere, eventliste, patcher, stamina, sjekklistens nullstilling).
// Alle tidspunkter er faste, ingen nedtelling og ingenting diktes opp.

const HOUR = 3_600_000;
export const WINDOW = 24 * HOUR;
export const MIN_STREAK = 2; // en streak på 1 dag er ikke noe å advare om

const isObj = (o) => !!o && typeof o === 'object';
const num = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const gamesOf = (state) => (Array.isArray(state?.games) ? state.games.filter((g) => isObj(g) && typeof g.id === 'string') : []);
const nameOf = (g) => shortGame(g) || g.id;

// Når appen sist ble åpnet (ms), eller 0 ved første gang. Leser state.visit (renset i electron/visit.cjs).
export const lastOpened = (state) => visit.readVisit(state?.visit).last;

// Bannere og hentede/manuelle events som { name, start?, end? } for ett spill. Ugyldige oppføringer hoppes over.
function spans(state, g) {
  const out = [];
  const add = (list, what) => {
    for (const b of Array.isArray(list) ? list : []) {
      if (!isObj(b) || typeof b.name !== 'string' || !b.name) continue;
      out.push({ what, name: b.name, start: num(b.start) ? b.start : null, end: num(b.end) ? b.end : null });
    }
  };
  const banners = state?.banners?.[g.id];
  add(banners, 'banner');
  add(state?.eventFeed?.[g.id], 'event');
  add(state?.events?.[g.id]?.manual, 'event');
  return out;
}

// Alle hendelser med fast tidspunkt for ett spill: { at, kind, title, ... }. Brukes av begge widgetene.
export function timed(state, g, from, to) {
  const out = [];
  const name = nameOf(g);
  for (const s of spans(state, g)) {
    const label = s.what === 'banner' ? `${s.name} banner` : s.name;
    if (s.start !== null && s.start > from && s.start <= to) out.push({ game: g.id, kind: `${s.what}-start`, at: s.start, title: `${label} starts`, past: `${label} started` });
    if (s.end !== null && s.end > from && s.end <= to) out.push({ game: g.id, kind: `${s.what}-end`, at: s.end, title: `${label} ends`, past: `${label} ended` });
  }
  let list = [];
  try { list = gameEvents(g, to); } catch { list = []; }
  for (const e of list) {
    if (e.expected || !num(e.at) || !(e.at > from && e.at <= to)) continue;
    if (e.kind === 'update') out.push({ game: g.id, kind: 'patch', at: e.at, title: `${name} ${e.version ?? 'update'} releases`, past: `${name} ${e.version ?? 'update'} released` });
    else if (e.kind === 'phase2') out.push({ game: g.id, kind: 'phase2', at: e.at, title: `${name} phase 2 banners start`, past: `${name} phase 2 banners started` });
  }
  return out;
}

const byTime = (a, b) => a.at - b.at || a.game.localeCompare(b.game) || a.kind.localeCompare(b.kind) || a.title.localeCompare(b.title);

// Hva som har skjedd siden Atlas sist ble åpnet. Gir { first, items, more }:
//   first  første åpning (ingen lagret tid): ingenting å sammenligne med, UI viser en rolig tekst
//   items  nyeste først, høyst `max`: økter per spill, bannere/events som startet eller sluttet, nye patcher
//   more   hvor mange flere som ikke vises
// Vinduet er (last, now]: noe nøyaktig ved last regnes som sett, noe nøyaktig ved now regnes som skjedd.
export function sinceLast(state, now = Date.now(), max = 6) {
  const last = lastOpened(state);
  if (!last) return { first: true, last: 0, items: [], more: 0 };
  const items = [];
  if (last < now) {
    for (const g of gamesOf(state)) {
      const mine = (Array.isArray(state?.sessions) ? state.sessions : [])
        .filter((s) => isObj(s) && s.game === g.id && num(s.end) && s.end > last && s.end <= now);
      if (mine.length) {
        const ms = mine.reduce((n, s) => n + Math.max(0, (num(s.start) ? s.end - s.start : 0)), 0);
        items.push({ game: g.id, kind: 'sessions', at: Math.max(...mine.map((s) => s.end)), count: mine.length, ms,
          title: `${mine.length} ${mine.length === 1 ? 'session' : 'sessions'} in ${nameOf(g)}` });
      }
      for (const e of timed(state, g, last, now)) items.push({ ...e, title: e.past });
    }
  }
  items.sort((a, b) => b.at - a.at || byTime(a, b));
  return { first: false, last, items: items.slice(0, max), more: Math.max(0, items.length - max) };
}

export const next24Key = i => JSON.stringify([i.game, i.kind, i.at, i.title, i.timerId]);

// Hva som skjer de neste 24 timene, i tidsrekkefølge: nullstillinger, banner/event-slutt og -start, patcher, full stamina, cooldowns som kjører.
// Vinduet er [now, now + 24 t]: begge kantene er med. Bare hendelser med kjent klokkeslett tas med.
export function next24(state, now = Date.now(), max = 8) {
  const end = now + WINDOW;
  const items = [];
  for (const g of gamesOf(state)) {
    const name = nameOf(g);
    const reset = g.checklist?.reset;
    const r = reset ? nextReset(now, reset) : null;
    if (r !== null && r >= now && r <= end) items.push({ game: g.id, kind: 'daily-reset', at: r, title: `${name} daily reset` });
    for (const e of timed(state, g, now - 1, end)) items.push({ game: g.id, kind: e.kind, at: e.at, title: e.title });
    // Claim- og shop-frister på events (idé 136) og faste månedlige frister: bare de som er lagt inn, i vinduet.
    try {
      for (const e of listed(build(g.id, state?.eventFeed?.[g.id], state?.events?.[g.id], now), now)) {
        if (num(e.claim) && e.claim >= now && e.claim <= end) items.push({ game: g.id, kind: 'claim', at: e.claim, title: `${e.name} rewards claim ends` });
        if (num(e.shop) && e.shop >= now && e.shop <= end) items.push({ game: g.id, kind: 'shop', at: e.shop, title: `${e.name} shop closes` });
      }
      for (const x of expiring.dates(g, now, end)) items.push({ game: g.id, kind: x.kind, at: x.at, title: x.kind === 'shop' ? `${x.name} shop closes` : `${x.name} rewards claim ends` });
    } catch { /* ugyldige eventdata */ }
    let rs = [];
    try { rs = resetEvents(g, now, end); } catch { rs = []; }
    for (const e of rs) if (num(e.at) && e.at >= now && e.at <= end) items.push({ game: g.id, kind: 'reset', at: e.at, title: `${e.name} resets` });
    const entry = state?.stamina?.[g.id];
    if (g.stamina && entry && summary(entry, now, g.stamina)) {
      const t = fullAt(entry.value, entry.at, g.stamina);
      if (t !== null && t >= now && t <= end) items.push({ game: g.id, kind: 'stamina', at: t, title: `${g.stamina.name} full` });
    }
    // Livestream (spec 104): bare bekreftede streamer (klokkeslett fra offisiell kunngjøring) i vinduet.
    for (const k of Array.isArray(g.livestream?.known) ? g.livestream.known : []) {
      const at = k?.confirmed === true ? notify.patchStart(k.date, k.at) : null;
      if (at !== null && at >= now && at <= end) items.push({ game: g.id, kind: 'livestream', at, title: `${name} ${k.version} livestream` });
    }
    // Cooldowns (spec 126): bare timere som kjører og blir klare i vinduet. Bounties er ikke med (ukentlig nullstilling står allerede her).
    for (const c of flat(g, state?.cooldowns?.[g.id])) {
      const e = c.entry;
      if (e && cooldownState(e, now) === 'running' && e.readyAt <= end) {
        items.push({ game: g.id, kind: 'cooldown', at: e.readyAt, title: `${name} ${c.name} ready`, timerId: `${c.id}:${e.at}` });
      }
    }
  }
  const seen = new Set();
  const all = items.sort(byTime).filter((i) => { const k = next24Key(i); if (seen.has(k)) return false; seen.add(k); return true; });
  return { items: all.slice(0, max), more: Math.max(0, all.length - max) };
}

/* ---------- én "Coming up"-liste (spec 216) ---------- */

const ACTION = { play: ['event-end', 'ends'], claim: ['claim', 'rewards claim ends'], shop: ['shop', 'shop closes'] };

// Den mest hastende event-handlingen (spill, hent eller bruk) de neste 24 timene, eller null. `check` og `none` er aldri handlinger.
// Lik frist: spillrekkefølgen i state.games, så eventnavnet.
export function urgentAction(state, now = Date.now()) {
  let best = null;
  for (const g of gamesOf(state)) {
    let list = [];
    try { list = listed(build(g.id, state?.eventFeed?.[g.id], state?.events?.[g.id], now), now); } catch { /* ugyldige eventdata */ }
    for (const e of list) {
      const { stage, by } = nextAction(e, now);
      if (!ACTION[stage] || by < now || by > now + WINDOW) continue;
      // Spillene går i rekkefølge, så et senere spill vinner bare med en tidligere frist.
      if (best && (by > best.at || (by === best.at && (best.game !== g.id || e.name.localeCompare(best.name) >= 0)))) continue;
      const [kind, what] = ACTION[stage];
      best = { game: g.id, kind, at: by, title: `${e.name} ${what}`, name: e.name };
    }
  }
  return best && { game: best.game, kind: best.kind, at: best.at, title: best.title };
}

// Listen i widgeten: `soon` er de neste 24 timene (`limit` rader til man åpner resten), `later` er datoene etter det.
// Den mest hastende handlingen skjules aldri: ligger den utenfor de første radene, tar den den siste plassen.
// `events` er den filtrerte listen fra Home (gameEvents, resetEvents og ønskelisten).
export function comingList(state, events, now = Date.now(), { limit = 5, expanded = false } = {}) {
  const all = next24(state, now, Infinity).items;
  const action = urgentAction(state, now);
  let urgent = action && all.find((i) => i.game === action.game && i.kind === action.kind && i.at === action.at && i.title.trim() === action.title);
  if (action && !urgent) {
    urgent = action;
    all.push(action);
    all.sort(byTime);
  }
  const rows = expanded ? all : all.slice(0, limit);
  if (urgent && !rows.includes(urgent)) rows[rows.length - 1] = urgent;
  const rest = (Array.isArray(events) ? events : []).filter((e) => isObj(e) && !(num(e.at) && !e.expected && e.at <= now + WINDOW));
  const later = comingUp(rest, 4, 3);
  return { soon: { rows, more: all.length - rows.length, total: all.length }, later, empty: !all.length && !later.length };
}

export const soonMoreText = (n) => `Show ${n} more in the next 24 hours`;

// Spill der en streak på minst MIN_STREAK dager er i live, men i dag ikke er spilt ennå: spill i dag holder den i gang.
// Et spill som spilles akkurat nå (state.playing) regnes som spilt i dag. Lengste streak først.
// Etter midnatt uten spilling er streaken brutt og varselet forsvinner (dag = lokal kalenderdag, som resten av appen).
export function streakWarnings(state, now = Date.now()) {
  const sessions = Array.isArray(state?.sessions) ? state.sessions : [];
  const playing = new Set(Array.isArray(state?.playing) ? state.playing : []);
  const out = [];
  for (const g of gamesOf(state)) {
    if (playing.has(g.id) || restsToday(state?.breaks, g.id, now)) continue;
    const st = streak(sessions.filter((s) => isObj(s) && s.game === g.id && num(s.start) && num(s.end)), now, restDays(state?.breaks, g.id));
    if (st.current >= MIN_STREAK && !st.playedToday) out.push({ game: g.id, days: st.current, name: nameOf(g) });
  }
  return out.sort((a, b) => b.days - a.days || a.game.localeCompare(b.game));
}
