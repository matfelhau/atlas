// Ren logikk for Savings-fanen: inntekt fram til neste patch, og om pullene rekker til ønskelisten.
// Testes i test/savings.test.mjs. Validering av innstillingene er delt med main (electron/savings.cjs).
import shared from '../electron/savings.cjs';
import { patches } from './time.js';
import { totalPulls, itemPlural } from './pulls.js';
import { effective, visible } from './shelf.js';
import { versionsFrom } from './versions.js';
import { wishStatus, bannerId } from './banners.js';
import { build as buildEvents } from './events.js';
import { reserveOdds, splitLabel, pct, featuredBranches } from './odds.js';
import { uiDate, shortGame } from './labels.js';
export const { MAX_EXTRA, MAX_RESERVE, cleanSavings, applySavings, stripDemoReserve } = shared;
// Live savings after a save: the same demo strip as main (set-savings), so the screen matches a reload.
export const savingsAfterSave = (savings, games, gameId, value) => applySavings(savings, games, gameId, stripDemoReserve(value));

// Live state after the user's first personal pulls entry: the marked demo reserve (demoReserve: true) is not theirs, so it
// leaves the live savings at once (main never stores it). An unmarked reserve, other games and other settings stay.
export function dropDemoReserve(savings, gameId) {
  const cur = savings?.[gameId];
  if (!cur || cur.demoReserve !== true) return savings;
  const { reserve, demoReserve, ...rest } = cur;
  const next = { ...savings };
  if (Object.keys(rest).length) next[gameId] = rest;
  else delete next[gameId];
  return next;
}
// Live savings after a pulls edit: when the game now has a personal pulls entry, the demo reserve is dropped.
export function savingsAfterPulls(savings, pulls, gameId) {
  const mine = pulls?.[gameId];
  const has = !!mine && typeof mine === 'object' && Object.keys(mine).length > 0;
  return has ? dropDemoReserve(savings, gameId) : savings;
}

// The wishlist the Reserve odds may use. The demo wishlist (wishlistDemo: shown only because the user has none) is a sample
// target, so it only counts while the whole estimate is demo too: demo pulls and the marked demo reserve. With a personal
// wallet or a personal reserve there is no target, and the widget shows the no-target hint instead of demo odds.
export function reserveWishlist(wishlist, wishlistDemo, demoPulls, settings) {
  const list = Array.isArray(wishlist) ? wishlist : [];
  if (!wishlistDemo) return list;
  return demoPulls && settings?.demoReserve === true ? list : [];
}

// The one rule for a sample wallet next to the user's own wishlist, shared by Home (crossGame) and Savings so they cannot disagree:
// the sample pulls, pity and guarantee are not the user's, so the balance is unknown (undefined), never sample math.
export function walletForView(value, demoPulls, wishlist, wishlistDemo) {
  const ownList = Array.isArray(wishlist) && wishlist.length > 0 && !wishlistDemo;
  return demoPulls && ownList ? undefined : value;
}

const DAY_MS = 86400000;
const WEEK = 7;

// Lokal midnatt for et tidspunkt (samme dagsbegrep som src/time.js).
export const startOfDay = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
// Hele kalenderdager fra a til b (negativt hvis b er før a). Round gjør at sommertid ikke gir 23/25-timers feil.
export const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / DAY_MS);
const addDays = (t, n) => { const d = new Date(startOfDay(t)); d.setDate(d.getDate() + n); return d.getTime(); };

// Antall måneds-krediteringer (dag i måneden i `on`) som havner etter `from` og til og med `to` (lokale dager).
function monthlyHits(on, from, to) {
  const a = startOfDay(from);
  const b = startOfDay(to);
  if (b <= a) return 0;
  let n = 0;
  const d = new Date(a);
  for (let y = d.getFullYear(), m = d.getMonth(); new Date(y, m, 1).getTime() <= b; m++) {
    for (const day of on) {
      const t = new Date(y, m, day).getTime();
      if (t > a && t <= b) n++;
    }
  }
  return n;
}

// Inntekt fra og med dagen etter `from` til og med `to`. Hver linje: { id, name, unit, amount }.
// settings = { welkin?, extra? } (extra = valuta per dag). Gir pulls avrundet ned (valuta / rate + pull-gjenstander).
// Event-belønninger er aldri en del av inntekten: en linje hvis id er i `eventIds` hoppes over og listes i `skipped`.
export function incomeUntil(model, settings, from, to, rate = 160, eventIds = null) {
  const days = Math.max(0, daysBetween(from, to));
  const set = settings || {};
  const lines = [];
  const skipped = [];
  const isEvent = (id) => !!eventIds && eventIds.has(id);
  for (const i of model?.income || []) {
    if (isEvent(i.id)) { skipped.push(i.id); continue; }
    if (i.toggle === 'welkin' && !set.welkin) continue;
    const times = i.per === 'day' ? days : monthlyHits(i.on || [], from, to);
    lines.push({ id: i.id, name: i.name, unit: i.unit, amount: times * i.amount });
  }
  if (Number.isInteger(set.extra) && set.extra > 0) {
    if (isEvent('extra')) skipped.push('extra');
    else lines.push({ id: 'extra', name: 'Your extra income', unit: 'currency', amount: days * set.extra });
  }
  const sum = (u) => lines.filter((l) => l.unit === u).reduce((a, l) => a + l.amount, 0);
  const r = Number.isFinite(rate) && rate > 0 ? rate : 160;
  const currency = sum('currency');
  const items = sum('pull');
  return { days, lines, skipped, currency, items, pulls: Math.floor(currency / r) + items };
}

// Pulls som trengs for én 5★ (C0): best = til myk pity (heldig, vinner 50/50), worst = hard pity, og dobbelt
// hvis 50/50 kan tapes. Pity og garanti gjelder bare for første mål; senere mål starter på 0 uten garanti.
export function needFor(banner, pity = 0, guaranteed = false) {
  const p = Number.isFinite(pity) ? Math.min(Math.max(Math.floor(pity), 0), banner.hard - 1) : 0;
  const g = !!banner.guarantee && !!guaranteed;
  const hard = banner.hard * (banner.guarantee && !g ? 2 : 1);
  return { best: Math.max(1, banner.soft - p), worst: hard - p };
}

// Status mot en mengde pulls: 'covered' (rekker i verste fall), 'maybe' (rekker bare med flaks), 'short',
// og 'unknown' når vi ikke vet hvor mange pulls som finnes (null).
const statusOf = (need, pulls) => (pulls === null ? 'unknown' : need.worst <= pulls ? 'covered' : need.best <= pulls ? 'maybe' : 'short');

// Ønskelisten i rekkefølge med kumulativ fordeling: mål nr. 2 får bare det som er igjen etter mål nr. 1.
// targets = [{ id, name }], have = pulls nå, byPatch = pulls nå + inntekt (null uten patchdato).
// Gir [{ id, name, best, worst, bestCum, worstCum, now, patch, short }]; short = manglende pulls i verste fall ved patch (eller nå).
// Med have === null er now/patch 'unknown' og short null.
export function allocate(targets, banner, state, have, byPatch = null) {
  let bestCum = 0;
  let worstCum = 0;
  return (targets || []).map((t, i) => {
    const n = needFor(banner, i === 0 ? state?.pity : 0, i === 0 ? state?.guaranteed : false);
    bestCum += n.best;
    worstCum += n.worst;
    const cum = { best: bestCum, worst: worstCum };
    const horizon = byPatch ?? have;
    return {
      id: t.id, name: t.name, best: n.best, worst: n.worst, bestCum, worstCum,
      now: statusOf(cum, have),
      patch: have === null ? 'unknown' : byPatch === null ? null : statusOf(cum, byPatch),
      short: have === null ? null : Math.max(0, worstCum - horizon),
    };
  });
}

// Neste patch etter `now`: { version, day, expected } eller null uten patchdato i spillets config.
export function nextPatch(game, now) {
  const today = startOfDay(now);
  const found = patches(game, addDays(today, 400)).find((p) => p.day > today);
  return found ? { version: found.version, day: found.day, expected: found.expected } : null;
}

// Pulls ved starten av hver uke fram til målet: [{ day, pulls }], første punkt er i dag. Siste punkt er målet.
export function weekly(model, settings, base, from, to, rate = 160, eventIds = null) {
  if (base === null) return [];
  const total = daysBetween(from, to);
  if (total <= 0) return [];
  const out = [];
  for (let d = 0; d < total; d += WEEK) out.push(d);
  out.push(total);
  return out.map((d) => ({ day: addDays(from, d), pulls: base + incomeUntil(model, settings, from, addDays(from, d), rate, eventIds).pulls }));
}

// Reserven spilleren velger (pulls å beholde). have = pulls (null uten lommebok). Satt = heltall 1 eller mer.
// Uten reserve er free = have og short = 0. Uten lommebok er free og short null, aldri 0.
export function reserveStatus(have, reserve) {
  const set = Number.isInteger(reserve) && reserve >= 1;
  if (!set) return { set: false, reserve: 0, free: have, short: 0 };
  if (have === null) return { set: true, reserve, free: null, short: null };
  return { set: true, reserve, free: Math.max(0, have - reserve), short: Math.max(0, reserve - have) };
}

// Alt Savings-fanen viser, samlet. game = spilloppføring (pulls, savings, patches), value = state.pulls[game.id],
// wishlist = id-er, names = id -> navn. Uten patchdato er prognosen null og bare "nå" regnes.
// events = event-listen fra build() i src/events.js; id-ene hindrer at en belønning telles to ganger.
// Uten pulls (have === null) er byPatch null, målene 'unknown', short null og series tom; income er fortsatt et estimat.
export function summary(game, value, settings, wishlist, names, now, rate = game.pulls.rate || 160, events = [], demoPulls = false) {
  const banner = game.pulls.banners[0];
  const have = totalPulls(value?.wallet, rate);
  const patch = nextPatch(game, now);
  const eventIds = new Set((events || []).map((e) => e.id));
  const income = patch ? incomeUntil(game.savings, settings, now, patch.day, rate, eventIds) : null;
  const byPatch = income && have !== null ? have + income.pulls : null;
  const targets = (wishlist || []).map((id) => ({ id, name: names?.[id] || id }));
  // The reserve is the player's own, so it is only measured against their own balance. While the pulls shown are the demo
  // wallet (demoPulls) and the reserve is not the demo reserve, the personal balance is missing: Unknown, never demo math.
  const ownBalance = !demoPulls || settings?.demoReserve === true;
  const reserveHave = ownBalance ? have : null;
  const reserveBy = ownBalance ? byPatch : null;
  return {
    have, patch, income, byPatch, reserveHave,
    reserve: reserveStatus(reserveHave, settings?.reserve),
    reserveByPatch: reserveBy === null ? null : reserveStatus(reserveBy, settings?.reserve),
    pityKnown: Number.isFinite(value?.pity?.[banner.id]),
    pity: Math.max(0, value?.pity?.[banner.id] || 0),
    guaranteed: !!banner.guarantee && !!value?.guaranteed?.[banner.id],
    daysLeft: patch ? daysBetween(now, patch.day) : null,
    targets: allocate(targets, banner, { pity: value?.pity?.[banner.id], guaranteed: value?.guaranteed?.[banner.id] }, have, byPatch),
    series: patch ? weekly(game.savings, settings, have, now, patch.day, rate, eventIds) : [],
  };
}

// ---- Net income by version (idé 124) ----
// Verdien av en lommebokavlesning i spillets valuta: currency + items * rate. Mangler et av tallene teller det som 0.
export const walletValue = (reading, rate = 160) => {
  const r = Number.isFinite(rate) && rate > 0 ? rate : 160;
  return (reading?.currency || 0) + (reading?.items || 0) * r;
};

// Nettoendring av lommeboken per versjon, nyeste først. log = avlesninger for ett spill ({ at, currency, items }),
// versions = versionsFrom(game, now), model = game.savings. Et spenn er to etterfølgende avlesninger og hører til en
// versjon bare når begge ligger i [start, end). Et spenn over en grense telles ingen steder; den senere versjonen får crossing + 1.
// state: 'unknown' uten spenn (net/est/diff er da null, aldri 0), 'partial' under 80 % av dagene dekket, ellers 'full'.
export function netByVersion(log, versions, model, settings, rate = 160, eventIds = null) {
  const list = (Array.isArray(log) ? log : []).filter((r) => r && Number.isFinite(r.at)).sort((a, b) => a.at - b.at);
  const vs = Array.isArray(versions) ? versions : [];
  const r = Number.isFinite(rate) && rate > 0 ? rate : 160;
  const inside = (v, t) => t >= v.start && t < (v.end ?? Infinity);
  const rows = vs.map((v) => ({ name: v.name, start: v.start, end: v.end, now: v.now, days: v.elapsed ?? v.days, coveredDays: 0, readings: list.filter((x) => inside(v, x.at)).length, net: 0, est: 0, diff: null, crossing: 0, state: 'unknown', spans: 0 }));
  for (let i = 1; i < list.length; i++) {
    const a = list[i - 1];
    const b = list[i];
    const ia = vs.findIndex((v) => inside(v, a.at));
    const ib = vs.findIndex((v) => inside(v, b.at));
    if (ib < 0) continue;
    const row = rows[ib];
    if (ia === ib) {
      const inc = incomeUntil(model, settings, a.at, b.at, r, eventIds);
      row.net += walletValue(b, r) - walletValue(a, r);
      row.est += inc.currency + inc.items * r;
      row.coveredDays += daysBetween(a.at, b.at);
      row.spans++;
    } else if (ia >= 0) row.crossing++;
  }
  return rows.map(({ spans, ...row }) => {
    if (!spans) return { ...row, net: null, est: null, diff: null, coveredDays: 0, state: 'unknown' };
    return { ...row, diff: row.net - row.est, state: row.coveredDays < 0.8 * row.days ? 'partial' : 'full' };
  }).reverse();
}

// Snitt av net for avsluttede versjoner (now: false) med state 'full'. null uten noen. Den pågående versjonen er aldri med.
export function averageNet(rows) {
  const used = (rows || []).filter((x) => !x.now && x.state === 'full' && Number.isFinite(x.net));
  return used.length ? Math.round(used.reduce((n, x) => n + x.net, 0) / used.length) : null;
}

// Én rad per synlig spill med pulls, til Home-widgeten "Pull savings". Ingen sum på tvers av spill og ingen estimat.
// mods = { [gameId]: gameModule(id) }. have/currency/items er null uten lagret lommebok (aldri 0).
// reserve er null uten satt reserve (#135). Reserven er spillerens egen: mot demo-lommeboken regnes bare den merkede demo-reserven
// (demoReserve), ellers er free null (Unknown), aldri demo-regning.
// Home shows one wallet with one date: the sample wallet only takes dates from the sample log, a saved wallet only from the user's own.
// (Savings keeps the user's own log either way.) A sample wallet next to the user's own wishlist has no log.
function walletLogFor(state, game) {
  const walletDemo = (state.pullsDemo || []).includes(game.id);
  const hide = walletForView(true, walletDemo, state.wishlist?.[game.id], (state.wishlistDemo || []).includes(game.id)) === undefined;
  const logDemo = (state.walletLogDemo || []).includes(game.id);
  return !hide && logDemo === walletDemo && Array.isArray(state.walletLog?.[game.id]) ? state.walletLog[game.id] : [];
}
export function crossGame(state, mods = {}, now = Date.now()) {
  const games = Array.isArray(state?.games) ? state.games : [];
  const pulls = state?.pulls && typeof state.pulls === 'object' ? state.pulls : {};
  const num = (v) => (Number.isFinite(v) ? v : null);
  return games.filter((g) => g && g.pulls && typeof g.pulls === 'object' && visible(effective(state.shelf?.[g.id], g, state.sessions, now))).map((game) => {
    // Demo and own data stay apart: a demo wallet never goes with the user's own wishlist (balance unknown, not made up).
    const walletDemo = (state.pullsDemo || []).includes(game.id);
    const view = (v) => walletForView(v, walletDemo, state.wishlist?.[game.id], (state.wishlistDemo || []).includes(game.id));
    const wallet = view(pulls[game.id])?.wallet;
    const have = totalPulls(wallet, game.pulls.rate);
    const log = walletLogFor(state, game);
    const at = log.reduce((m, r) => (Number.isFinite(r?.at) && r.at > (m ?? 0) ? r.at : m), null);
    // A demo wishlist or demo log never goes with a wallet the user saved: demo and own data stay apart.
    const demoList = (state.wishlistDemo || []).includes(game.id) && !walletDemo;
    const wishlist = Array.isArray(state.wishlist?.[game.id]) && !demoList ? state.wishlist[game.id] : [];
    const first = wishlist[0] ?? null;
    const target = first ? ((mods?.[game.id]?.characters || []).find((c) => c.id === first)?.name ?? null) : null;
    const settings = state.savings?.[game.id];
    const mine = !walletDemo || settings?.demoReserve === true;
    const status = reserveStatus(mine ? have : null, settings?.reserve);
    const feats = mods?.[game.id]?.features || game.features || [];
    return {
      game, have, currency: have === null ? null : num(wallet?.currency), items: have === null ? null : num(wallet?.items),
      currencyName: game.pulls.currency || '', itemName: itemPlural(game.pulls.item), at, target, reserve: status.set ? status : null,
      wishlist, settings, log,
      href: `#/game/${game.id}/pulls/${feats.includes('savings') ? 'savings' : 'pity'}`,
    };
  });
}

// ---- Pull runway (spec 207) ----
// Per game: pulls now, expected income by each target's banner date, and what is left after earlier targets in the same game.
// Balances never move between games. Nothing is guessed: no banner date means "Date unknown", no income source means unknown.
const RUNWAY_VERSIONS = 3;
const RUNWAY_WEEKS = 8;
const plural = (n) => `${n} ${n === 1 ? 'pull' : 'pulls'}`;
const num = (v) => v.toLocaleString('en-GB');
const dateText = (t) => uiDate(t, { day: 'numeric', month: 'short' });
const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] || '');

// Pace from the newest finished versions with a full log: sum of net over sum of days, in currency per day. null at 0 or below.
function paceOf(log, game, settings, now, rate, eventIds) {
  if (!Array.isArray(log) || !log.length) return null;
  const rows = netByVersion(log, versionsFrom(game, now), game?.savings, settings, rate, eventIds)
    .filter((r) => !r.now && r.state === 'full' && Number.isFinite(r.net)).slice(0, RUNWAY_VERSIONS);
  const days = rows.reduce((n, r) => n + r.days, 0);
  const net = rows.reduce((n, r) => n + r.net, 0);
  return days > 0 && net > 0 ? { pace: net / days, versions: rows.length } : null;
}
// Currency per day from the player's own wallet log, or null.
export const ownPace = (log, game, settings, now, rate = 160, eventIds = null) => paceOf(log, game, settings, now, rate, eventIds)?.pace ?? null;

// Where income comes from for one game: own pace, the fixed sources, or unknown.
function incomeSource(game, state, now, log = walletLogFor(state, game)) {
  const rate = game.pulls?.rate || 160;
  const id = game.id;
  const eventIds = new Set(buildEvents(id, state?.eventFeed?.[id], state?.events?.[id], now).map((e) => e.id));
  const settings = state?.savings?.[id];
  const own = paceOf(log, game, settings, now, rate, eventIds);
  const kind = own ? 'own' : game.savings ? 'model' : 'unknown';
  return { kind, pace: own?.pace ?? null, versions: own?.versions ?? 0, rate, eventIds, settings, model: game.savings };
}
const pullsAt = (src, from, to) => {
  if (src.kind === 'unknown') return null;
  if (src.kind === 'own') return Math.floor((src.pace * Math.max(0, daysBetween(from, to))) / src.rate);
  return incomeUntil(src.model, src.settings, from, to, src.rate, src.eventIds).pulls;
};
// Expected pulls from now to date. kind 'own' | 'model' | 'unknown'; pulls is null for unknown, else a whole number rounded down.
export function incomeFor(game, state, date, now) {
  const src = incomeSource(game, state, now);
  return { kind: src.kind, pulls: pullsAt(src, now, date), versions: src.versions };
}

// Dated targets first (earliest first), then targets with no date. Ties and undated keep their given order.
export function drawOrder(targets) {
  const all = (targets || []).map((t, i) => ({ t, i }));
  const dated = all.filter((x) => Number.isFinite(x.t.date)).sort((a, b) => a.t.date - b.t.date || a.i - b.i);
  return [...dated, ...all.filter((x) => !Number.isFinite(x.t.date))].map((x) => x.t);
}

// One game's targets in draw order. value = state.pulls[game.id] (pity, guarantee), incomeAt(date) = pulls or null, have = pulls now or null.
// Pity and guarantee count only for the first target. A target with no date counts no income. Conflict: short with pulls taken before it.
export function runwayGame(game, value, targets, incomeAt, have) {
  const banner = game.pulls.banners[0];
  let allocated = 0;
  const took = [];
  return (targets || []).map((t, i) => {
    const need = needFor(banner, i === 0 ? value?.pity?.[banner.id] : 0, i === 0 ? !!value?.guaranteed?.[banner.id] : false).worst;
    const dated = Number.isFinite(t.date);
    const base = { ...t, date: dated ? t.date : null, need, from: [], allocated: have === null ? null : allocated };
    if (have === null) return { ...base, income: null, available: null, take: null, short: null, conflictWith: null };
    const income = dated ? incomeAt(t.date) : null;
    const available = Math.max(0, have + (income ?? 0) - allocated);
    const take = Math.min(need, available);
    const short = need - take;
    const conflictWith = short > 0 && took.length ? [...took] : null;
    const from = [...took];
    allocated += take;
    if (take > 0) took.push(t.name);
    return { ...base, from, income, available, take, short, conflictWith };
  });
}

// One entry per crossGame row. rates = { [gameId]: pull curves } (pullRates), only for the chance line.
export function runway(state, mods = {}, now = Date.now(), rates = {}) {
  return crossGame(state, mods, now).map((r) => {
    const { game, have } = r;
    const id = game.id;
    const value = have === null ? null : state.pulls?.[id]; // a hidden demo wallet never lends its pity or guarantee
    const names = mods?.[id]?.characters || [];
    const banners = Array.isArray(state.banners?.[id]) ? state.banners[id] : null;
    const src = incomeSource(game, state, now, r.log);
    const targets = drawOrder(r.wishlist.map((wid) => {
      const st = wishStatus(bannerId(wid), banners, null, now);
      return { id: wid, name: names.find((c) => c.id === wid)?.name ?? wid, date: st.kind === 'now' ? startOfDay(now) : st.kind === 'next' ? startOfDay(st.start) : null, live: st.kind === 'now' };
    }));
    const rows = runwayGame(game, value, targets, (d) => pullsAt(src, now, d), have);
    const conflicts = rows.filter((t) => t.conflictWith).map((t) => ({ first: t.conflictWith, target: t.name, short: t.short }));
    const series = have === null || src.kind === 'unknown' ? []
      : src.kind === 'model' ? weekly(src.model, src.settings, have, now, addDays(now, RUNWAY_WEEKS * WEEK), src.rate, src.eventIds)
        : Array.from({ length: RUNWAY_WEEKS + 1 }, (_, w) => ({ day: addDays(now, w * WEEK), pulls: have + pullsAt(src, now, addDays(now, w * WEEK)) }));
    const first = rows[0];
    const curves = rates?.[id];
    const banner = game.pulls.banners[0];
    const odds = first && first.available !== null && curves?.[banner.id]
      ? reserveOdds(game, value, { id: first.id, name: first.name, track: banner.id }, first.available, curves) : null;
    return {
      game, have, incomeKind: src.kind, versions: src.versions, href: r.href, targets: rows, conflicts, series,
      odds: odds ? { ...odds, pulls: first.available, split: splitLabel(curves[banner.id]) } : null,
    };
  });
}

// "A and B draw on the same pulls. B is 3 short." names the game, the earlier targets and the short target.
export const conflictText = (c, gameName) => `${gameName}: ${list([...c.first, c.target])} draw on the same pulls. ${c.target} is ${num(c.short)} short.`;

// Every string the widget shows for one runway row.
export function runwayText(row) {
  const { have } = row;
  const unknown = have === null;
  const targets = row.targets.map((t) => {
    const dated = t.date !== null;
    const date = !dated ? null : t.live ? 'On banner now' : dateText(t.date);
    const under = [];
    if (dated && !unknown) {
      under.push(`${num(have)} now.`);
      if (!t.live && t.income !== null) under.push(`${num(t.income)} expected by ${date}.`);
    } else if (!dated) under.push('No confirmed banner. Income is not counted.');
    if (!unknown && dated && t.allocated > 0) under.push(`${num(t.allocated)} go to ${list(t.from)}.`);
    const chips = [];
    if (!dated) chips.push({ text: 'Date unknown', kind: 'plain' });
    if (!unknown) {
      if (t.short === 0) chips.push({ text: 'Covered', kind: 'up' });
      else {
        chips.push({ text: `${num(t.short)} short`, kind: 'plain' });
        if (t.conflictWith) chips.push({ text: 'Conflict', kind: 'down' });
      }
    }
    return {
      id: t.id, name: t.name, date, title: date ? `${t.name} · ${date}` : t.name,
      right: unknown ? 'Unknown' : `${num(t.take)} of ${plural(t.need)}`, under: under.join(' '), chips,
      meter: unknown ? null : t.need > 0 ? t.take / t.need : 0,
    };
  });
  const income = unknown ? null
    : row.incomeKind === 'own' ? `Income from your last ${row.versions === 1 ? 'version' : `${row.versions} versions`}.`
      : row.incomeKind === 'model' ? 'Income from fixed sources. Estimate.' : 'Income unknown.';
  let chance = null;
  const o = row.odds;
  if (o) chance = o.known ? `Estimate: ${pct(o.chance)} for ${o.name} with ${plural(o.pulls)}.` : `Estimate. ${featuredBranches(o.name, o.branches, o.pulls, o.split)}`;
  return {
    name: row.game.name, label: `${shortGame(row.game)} pulls now`, have: unknown ? null : num(have),
    hint: unknown ? 'No wallet saved. Enter your pulls on the Pulls page.' : null, income, targets,
    noTarget: row.targets.length === 0 ? 'No wishlist target.' : null,
    conflicts: row.conflicts.map((c) => conflictText(c, row.game.name)), chance,
    bars: row.series.length ? { label: 'Pulls by week', note: 'The first bar is what you have. The rest is an estimate.' } : null,
  };
}
