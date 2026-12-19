// Busy day (spec 144): one list of what you would lose by skipping today. Pure logic, tested in test/busy-day.test.mjs.
// Everything is computed when the page renders. Times are fixed clock times, never countdowns. Atlas never estimates minutes.
import { overview, resetLabel, resetTime } from './checklist.js';
import { build, listed as listedEvents, nextAction } from './events.js';
import { rows as checkinRows } from './checkin.js';
import { summary, fullAt } from './stamina.js';
import { candidates } from './doNow.js';
import { dayKey } from './time.js';

const HOUR = 3600e3;
const RANK = { stamina: 0, daily: 1, weekly: 2, event: 3, checkin: 4 };

// Is the stored day today (local calendar day)? Compared on render, so it is off again after midnight with no timer.
export const isOn = (setting, now = Date.now()) => typeof setting === 'string' && setting !== '' && setting === dayKey(now);

// Minutes the player typed in Session plan for a checklist item (template item with check = id), or null.
export function minutesFor(value, itemId) {
  const list = Array.isArray(value?.template) ? value.template : [];
  const hit = list.find((i) => i && i.check === itemId);
  return Number.isInteger(hit?.minutes) && hit.minutes > 0 ? hit.minutes : null;
}

// state = { games, checklist, stamina, events, eventFeed, checkin, sessionPlan, plan }, mods = { [gameId]: gameModule }.
export function busyDay(state, mods = {}, now = Date.now(), details = {}) {
  const games = Array.isArray(state?.games) ? state.games : [];
  const order = Object.fromEntries(games.map((g, i) => [g.id, i]));
  const out = [];
  const push = (game, kind, key, title, reason, minutes, act) => out.push({ key, game, kind, title, reason, minutes, act });
  let optional = 0;

  const o = overview(games, state?.checklist, now);
  const listed = new Set();
  for (const r of o.rows) {
    const id = r.game.id;
    const cfg = r.game.stamina;
    const link = cfg?.checklist;
    const entry = link ? summary(state?.stamina?.[id], now, cfg) : null;
    const min = (itemId) => minutesFor(state?.sessionPlan?.[id], itemId);
    for (const i of r.daily.filter((x) => !x.done)) {
      const act = { type: 'check', gameId: id, itemId: i.id };
      if (entry && i.id === link) {
        const full = fullAt(state.stamina[id].value, state.stamina[id].at, cfg);
        if (entry.over || (r.dailyReset !== null && full <= r.dailyReset)) push(id, 'stamina', `stamina-${id}-${i.id}`, i.label, entry.text, min(i.id), act);
        else optional += 1;
      } else if (r.dailyReset !== null) push(id, 'daily', `daily-${id}-${i.id}`, i.label, `Resets ${resetTime(r.dailyReset)}`, min(i.id), act);
      else optional += 1;
    }
    const soon = r.weeklyReset !== null && r.weeklyReset > now && r.weeklyReset - now <= 24 * HOUR;
    for (const i of r.weekly.filter((x) => !x.done)) {
      if (soon) push(id, 'weekly', `weekly-${id}-${i.id}`, i.label, `Weekly resets ${resetLabel(r.weeklyReset)}`, min(i.id), { type: 'check', gameId: id, itemId: i.id });
      else optional += 1;
    }
    listed.add(id);
  }

  let hasEvents = false;
  for (const g of games) {
    const currency = mods?.[g.id]?.events?.currency;
    if (!currency) continue;
    hasEvents = true;
    // Same next action as Do now (#136, Maya M26): after the play deadline a claim or shop deadline inside 24 h still gives a row.
    for (const e of listedEvents(build(g.id, state?.eventFeed?.[g.id], state?.events?.[g.id], now), now)) {
      const { stage, by } = nextAction(e, now);
      const soon = by !== null && by - now <= 24 * HOUR;
      if (stage === 'shop') {
        if (soon) push(g.id, 'event', `event-shop-${e.id}`, 'Spend event currency', `${e.name} shop closes ${resetLabel(by)}`, null, { type: 'spent', gameId: g.id, eventId: e.id, name: e.name, end: e.end });
        else optional += 1;
        continue;
      }
      if (e.claimed || stage === 'check' || stage === 'none') continue; // unknown currency stays a detail in Event rewards
      if (Number.isFinite(e.reward) && e.reward > 0 && soon) {
        const reward = `${e.reward.toLocaleString('en-GB')} ${currency}`;
        const act = { type: 'claim', gameId: g.id, eventId: e.id };
        if (stage === 'claim') push(g.id, 'event', `event-${e.id}`, `Claim ${e.name} rewards`, `Claim by ${resetLabel(by)} · ${reward}`, null, act);
        else push(g.id, 'event', `event-${e.id}`, `Claim ${e.name}`, `Ends ${resetLabel(by)} · ${reward}`, null, act);
      } else optional += 1;
    }
  }

  const checkins = checkinRows(games, state?.checkin, now);
  for (const c of checkins) {
    if (!c.done) push(c.game.id, 'checkin', `checkin-${c.game.id}`, c.name, `Resets ${resetTime(c.resetAt)}`, null, { type: 'checkin', gameId: c.game.id });
  }

  // Upgrade farming is never a row; it only counts as optional.
  optional += candidates(state, mods, now, details).filter((c) => c.kind === 'upgrade').length;

  const rows = out.sort((a, b) => order[a.game] - order[b.game] || RANK[a.kind] - RANK[b.kind] || a.title.localeCompare(b.title));
  return {
    rows,
    optional,
    totalMin: rows.reduce((n, r) => n + (r.minutes || 0), 0),
    unknown: rows.filter((r) => r.minutes === null).length,
    available: o.rows.length > 0 || hasEvents || checkins.length > 0,
  };
}

// Button text for a row. Same words as Do now: a shop deadline says Spent, a claim says Claimed (M26).
export function actionLabel(r) {
  if (r?.act?.type === 'spent') return 'Spent';
  return r?.kind === 'event' ? 'Claimed' : 'Done';
}

// The header note for the list. Empty when there are no rows.
export function totalText({ rows, totalMin, unknown }) {
  if (!rows.length) return '';
  if (unknown === rows.length) return 'Time unknown';
  return unknown ? `About ${totalMin} min in total. ${unknown} without a time.` : `About ${totalMin} min in total`;
}
