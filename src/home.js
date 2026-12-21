import { uiDate } from './labels.js';
import { staleStamina } from './freshState.js';
import { seenText } from './missing.js';
import { summary, format, fullAt, num, reserveSummary, reserveFullAt, reserveValue } from './stamina.js';
import { overview } from './checklist.js';
import { gameEvents, startOfDay } from './time.js';
import { effective, visible } from './shelf.js';
import { railOrder } from './pins.js';
import { homePart } from './dailyRead.js';
import { doNow } from './doNow.js';
import { streakWarnings } from './today.js';
import { roundRows, order as roundOrder, forToday, finished, summaryText, editList } from './round.js';

export function widgetState(id, input) {
  if (id === 'since' && input?.first) return 'unread';
  if (id !== 'since' && id !== 'pins' && id !== 'recents') return 'filled';
  const items = id === 'since' ? input?.items : input;
  return Array.isArray(items) && items.length ? 'filled' : 'empty';
}

export function slimHint(id, state) {
  if (id === 'since' && state === 'unread') return 'Not recorded. Fills in from your next visit.';
  if (state !== 'empty') return '';
  if (id === 'pins') return 'None yet. Open a character and press Pin.';
  if (id === 'recents') return 'Nothing viewed yet. Characters and pages you open show up here.';
  if (id === 'since') return 'Nothing new since you last opened Atlas.';
  return '';
}

// Ren logikk for Home-fanen "Today": én statuslinje per spill. Testes i test/home.test.mjs.
// Alt er faste tidspunkt og tall regnet ut når siden tegnes, ingen nedtelling.

const WINDOW = 200 * 86_400_000; // hvor langt frem vi leter etter neste patch

const dateText = (t) => uiDate(t, { weekday: 'short', day: 'numeric', month: 'short' });

// Neste patch (ny versjon) fra i dag, eller null. Forventet dato får ~ foran.
export function nextPatch(game, now) {
  const today = startOfDay(now);
  let list = [];
  try { list = gameEvents(game, today + WINDOW); } catch { return null; }
  const e = list.filter((x) => x.kind === 'update' && x.day >= today)[0];
  return e || null;
}

// [{ game, parts: [{ text, strong? }], empty }] i samme rekkefølge som spillene.
// Spill uten data får tom parts og empty: true (UI viser "Nothing tracked yet").
export function statusLines(state, now = Date.now()) {
  const games = Array.isArray(state?.games) ? state.games : [];
  const ov = overview(games, state?.checklist, now);
  const byId = new Map(ov.rows.map((r) => [r.game.id, r]));
  return games.filter((g) => visible(effective(state?.shelf?.[g.id], g, state?.sessions, now))).map((game) => {
    const parts = [];
    const s = game.stamina ? summary(state?.stamina?.[game.id], now, game.stamina) : null;
    if (s && staleStamina(state, game, now)) {
      // An old number does not claim "Full" (spec 195): the stored value and when it was seen.
      const { value, at } = state.stamina[game.id];
      parts.push({ text: `${game.stamina.name} ${num(value)}/${num(s.max)}. ${seenText(at, now)}` });
    } else if (s) {
      parts.push({ text: `${game.stamina.name} ${num(s.current)}/${num(s.max)}`, strong: true });
      parts.push({ text: s.over ? s.text : `Full ${format(fullAt(state.stamina[game.id].value, state.stamina[game.id].at, game.stamina), now, true)}` });
    }
    const daily = homePart(game, state?.dailyRead?.[game.id], now);
    if (daily) parts.push(daily);
    const c = byId.get(game.id);
    if (c) parts.push({ text: `Checklist ${c.done}/${c.total} done` });
    const p = nextPatch(game, now);
    if (p) parts.push({ text: `${p.version ?? 'Update'} ${p.expected ? '~' : ''}${dateText(p.at || p.day)}` });
    return { game, parts, empty: parts.length === 0 };
  });
}

// "Weekly reset" in the header, as a fixed day: "Mon 21". Null when no game has a weekly reset.
const resetDay = (t) => uiDate(t, { weekday: 'short', day: 'numeric' });

// The note in the Today widget header: "{done} of {total} done. Weekly reset Mon 21." Empty without checklist items.
export function headNote({ done, total, weeklyReset } = {}) {
  if (!(total > 0)) return '';
  const base = `${done} of ${total} done.`;
  return Number.isFinite(weeklyReset) ? `${base} Weekly reset ${resetDay(weeklyReset)}.` : base;
}

const STREAK_LINES = 2;

export const shownGames = (state, now) => (Array.isArray(state?.games) ? state.games : []).filter((g) => visible(effective(state?.shelf?.[g.id], g, state?.sessions, now)));

// Card columns for the games on Home › Week (spec 221, Maya M52): 1, 2, 3, two and two for four, then three.
export function weekGameCols(n) {
  if (!Number.isInteger(n) || n < 1) return 0;
  return n === 4 ? 2 : Math.min(n, 3);
}

// Library order, independent of favourites. No session is different from a recorded zero.
export function todayCards(games, sessions) {
  const totals = new Map();
  for (const { game, start, end } of sessions) {
    totals.set(game, (totals.get(game) ?? 0) + (end - start));
  }
  return games
    .filter((game) => !game.hidden)
    .map((game) => ({ game, ms: totals.get(game.id) ?? null }));
}

// The round order Today starts from: the saved or default order without hidden or shelved games.
export const todayOrder = (state, now = Date.now()) => roundOrder({ ...state, games: shownGames(state, now) }, now);

// Edit order rows: only shown games. Ids of hidden games in the saved order are kept apart (see keepHidden).
export const todayEdit = (state, ids, now = Date.now()) => editList({ ...state, games: shownGames(state, now) }, ids);
// A new saved order from the editor (shown ids) keeps the hidden games' ids at the end, so they return in place-ish when shown again.
export function keepHidden(state, ids, now = Date.now()) {
  const shown = new Set(shownGames(state, now).map((g) => g.id));
  return [...ids, ...roundOrder(state, now).filter((id) => !shown.has(id) && !ids.includes(id))];
}

const ACTIVE = ['current', 'running', 'failed'];
// The active round as the widget shows it. When the game the round waits on was hidden after the start (and no shown game is
// active), the first shown pending game is presented as current, so Start, Skip and Set game file stay available.
// blockers: the hidden games, in round order, that are or become active before that game and have to be skipped first so the round itself moves on to that game.
function liveRound(state, shown, now) {
  const round = forToday(state?.round, now);
  const ids = new Set(shown.map((g) => g.id));
  if (!round || round.endedAt) return { state: { ...state, games: shown }, blockers: [] };
  const games = round.games.filter((g) => ids.has(g.id));
  // Walk the round the way main does: every hidden active game is skipped, then the first pending game becomes current. A hidden
  // pending game that gets there is skipped too, until a shown game is current (or nothing is left, and the round just ends).
  let blockers = round.games.filter((g) => !ids.has(g.id) && ACTIVE.includes(g.status)).map((g) => g.id);
  let out = games;
  if (blockers.length && !games.some((g) => ACTIVE.includes(g.status))) {
    const seen = new Set(blockers);
    let target = -1;
    for (const g of round.games) {
      if (g.status !== 'pending' || seen.has(g.id)) continue;
      if (ids.has(g.id)) { target = games.findIndex((x) => x.id === g.id); break; }
      blockers.push(g.id);
    }
    if (target >= 0) out = games.map((g, k) => (k === target ? { ...g, status: 'current' } : g));
    else blockers = [];
  } else blockers = [];
  return { state: { ...state, games: shown, round: { ...round, games: out } }, blockers };
}

// The round calls the widget makes for a press on a row. Hidden active games (blockers) are skipped first, so the round has
// moved on to the shown game and main accepts it (launch needs current or failed).
export const roundActions = (kind, id, blockers = []) => [
  ...blockers.map((b) => ['skip', b]),
  [kind, id],
];

// Everything the Today widget on Home shows (spec 215), from state that already exists.
// One status source (Maya M47): checklist ticks are read through overview(), like Busy day and the tray.
// A weekly item that is a shown Do first row has first: true and is not repeated in its column (the count still includes it).
export function todayList(state, mods = {}, now = Date.now(), details = {}, { max = 3, expanded = false } = {}) {
  const games = Array.isArray(state?.games) ? state.games : [];
  state = { ...state, games }; // helpers below read state.games
  const shown = games.filter((g) => visible(effective(state?.shelf?.[g.id], g, state?.sessions, now)));
  const shownIds = new Set(shown.map((g) => g.id));
  const vs = { ...state, games: shown }; // hidden and shelved games take no part in Do first or the round order

  const d = doNow(vs, mods, now, Infinity, details);
  // The "n dailies left" summary rows are dropped: those items are listed right below, per game.
  const all = d.rows.filter((r) => r.kind !== 'daily');
  const rows = expanded ? all : all.slice(0, max);
  const doFirst = { rows, more: expanded ? 0 : all.length - rows.length, fewer: expanded && all.length > max, count: all.length, calm: !d.hidden && all.length === 0, hidden: d.hidden };
  const first = new Set(rows.filter((r) => r.kind === 'weekly').map((r) => `${r.act.gameId}/${r.act.itemId}`));

  const ov = overview(shown, state?.checklist, now);
  const live = liveRound(state, shown, now);
  const rr = new Map(roundRows(live.state, now).filter((r) => shownIds.has(r.game.id)).map((r) => [r.game.id, r]));
  const byOverview = new Map(ov.rows.map((r) => [r.game.id, r]));
  const mark = (gameId, list) => list.map((i) => ({ id: i.id, label: i.label, done: i.done, first: !i.done && first.has(`${gameId}/${i.id}`) }));

  const columns = [];
  for (const game of shown) {
    const r = byOverview.get(game.id);
    // A round game with a checklist but no items still gets a column, with only its title row.
    if (!r && !rr.has(game.id)) continue;
    columns.push({
      game,
      done: r?.done ?? 0, total: r?.total ?? 0,
      daily: r ? mark(game.id, r.daily) : [], weekly: r ? mark(game.id, r.weekly) : [],
      dailyReset: r?.dailyReset ?? null, weeklyReset: r?.weeklyReset ?? null,
      streak: null, round: rr.get(game.id) || null,
    });
  }

  const streaks = [];
  const col = new Map(columns.map((c) => [c.game.id, c]));
  for (const w of streakWarnings(state, now)) {
    if (!shownIds.has(w.game)) continue;
    if (col.has(w.game)) col.get(w.game).streak = w.days;
    else if (streaks.length < STREAK_LINES) streaks.push({ game: w.game, name: w.name, days: w.days });
  }

  const round = forToday(state?.round, now);
  const active = !!round && !round.endedAt && !finished(round);
  const over = !!round && finished(round);
  return {
    hidden: doFirst.hidden && !columns.length && !streaks.length,
    done: ov.done, total: ov.total, weeklyReset: ov.weeklyReset,
    doFirst, games: columns, streaks,
    round: { active, over, blockers: live.blockers, startable: !active && roundOrder(vs, now).length > 0, summary: over ? summaryText(round) : null },
  };
}

// Spill-id-ene fra statusLines i rekkefølgen som railen bruker: favoritter først, så resten.
export function gameOrder(state, now = Date.now()) {
  const shown = new Set(statusLines(state, now).map((l) => l.game.id));
  return railOrder((Array.isArray(state?.games) ? state.games : []).filter((g) => shown.has(g.id)), state?.pins?.favourites).map((g) => g.id);
}

// statusLines med favourite lagt til, sortert etter plassen i order. Ukjente id-er kommer sist i spillrekkefølge.
// order = null betyr gameOrder(state, now). Rekkefølgen kan fryses av kalleren (Maya M52).
export function gameRows(state, now = Date.now(), order = null) {
  const ord = Array.isArray(order) ? order : gameOrder(state, now);
  const favs = Array.isArray(state?.pins?.favourites) ? state.pins.favourites : [];
  const rank = (id) => { const i = ord.indexOf(id); return i < 0 ? ord.length : i; };
  return statusLines(state, now)
    .map((l, i) => ({ l, i }))
    .sort((a, b) => rank(a.l.game.id) - rank(b.l.game.id) || a.i - b.i)
    .map(({ l }) => ({ ...l, favourite: favs.includes(l.game.id) }));
}

// Sant når raden ikke lenger står i favorittrekkefølgen.
export function orderPending(state, order, now = Date.now()) {
  const shown = gameRows(state, now, order).map((r) => r.game.id);
  const fresh = gameOrder(state, now);
  return shown.length !== fresh.length || shown.some((id, i) => id !== fresh[i]);
}

// Stamina-stripen øverst på Home (spec 220): ett kort per synlig spill med stamina, i spillrekkefølge.
// set er false uten lest verdi (current, pct, text og seen er da null). Alt er faste tidspunkt, ingen nedtelling.
export function staminaStrip(state, now = Date.now()) {
  const games = Array.isArray(state?.games) ? state.games : [];
  return games.filter((g) => g.stamina && visible(effective(state?.shelf?.[g.id], g, state?.sessions, now))).map((game) => {
    const cfg = game.stamina;
    const entry = state?.stamina?.[game.id];
    const s = summary(entry, now, cfg);
    const res = reserveSummary(entry && typeof entry === 'object' ? entry : null, now, cfg);
    let reserve = null;
    if (res) {
      const at = res.set && res.max !== null ? reserveFullAt(entry, cfg) : null;
      reserve = {
        label: res.set ? `Reserve ${reserveValue(res, '')}` : 'Reserve not read',
        text: !res.set ? '' : res.max === null || at === null ? 'Fill time unknown' : res.full ? `Full since ${format(at, now)}` : `Full ${format(at, now)}`,
        full: res.full,
      };
    }
    return {
      game, name: cfg.name, set: !!s,
      current: s ? num(s.current) : null, max: num(cfg.max), pct: s ? s.pct : null,
      lost: s ? s.lost : false, text: s ? s.text : null, seen: s ? s.seen : null, reserve,
    };
  });
}
