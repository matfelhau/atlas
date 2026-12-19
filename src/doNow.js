import { collectActions, read as readPasses } from './passes.js';
import { restsToday } from './breaks.js';
import { shortGame } from './labels.js';
// "Do now" på Home › Today (forslag M1): høyst tre handlinger fra sjekklisten, event-belønninger og oppgraderingsplanen.
// Ren logikk, testes i test/do-now.test.mjs. Ingen nedtelling: alle tider er faste klokkeslett.
import { overview, read, resetLabel, resetTime } from './checklist.js';
import { build, cleanEvents, listed, nextAction } from './events.js';
import { domainOpen, valid } from './upgrades.js';
import { dropsFor, matchGroup, dropGroups } from './doubleDrops.js';
import { groupBySource } from './sharedFarming.js';

const HOUR = 3600e3;
const SCORE = { weekly: 100, event: 90, upgrade: 70, daily: 50, pass: 40 };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// state = { games, checklist, events, eventFeed, plan }, mods = { [gameId]: gameModule }, details = { [gameId]: details } (valgfri;
// uten den er talentkostnader ukjente og oppgraderinger hoppes over). Gir [{ key, game, kind, score, title, reason, act }].
export function candidates(state, mods = {}, now = Date.now(), details = {}) {
  const games = Array.isArray(state?.games) ? state.games.filter(g => !restsToday(state.breaks, g.id, now)) : [];
  const order = Object.fromEntries(games.map((g, i) => [g.id, i]));
  const out = [];
  const push = (game, kind, key, title, reason, act, extra) => out.push({ key, game, kind, score: SCORE[kind], title, reason, act, ...extra });

  // A sample pass alone should not activate three untouched checklists on first run.
  // The in-memory demo plan, demo events and automatic feed are not personal activity.
  const sampleOnly = state?.passesDemo?.length && !Object.keys(state.checklist?.checks || {}).length && !state.checklist?.days?.length
    && !Object.values(state.plan || {}).some(list => Array.isArray(list) && list.some(item => !/^demo-/.test(item?.id)))
    && !Object.values(state.events || {}).some(value => {
      const { manual, claimed, rewards } = cleanEvents(value, now);
      const mine = (id) => !/^demo-/.test(id);
      return manual.some(e => mine(e.id)) || claimed.some(mine) || Object.keys(rewards).some(mine);
    });
  const o = overview(sampleOnly ? [] : games, state?.checklist, now);
  for (const r of o.rows) {
    const name = shortGame(r.game);
    if (r.weeklyReset !== null && r.weeklyReset > now && r.weeklyReset - now <= 24 * HOUR) {
      for (const i of r.weekly.filter((x) => !x.done)) push(r.game.id, 'weekly', `weekly-${r.game.id}-${i.id}`, i.label, `Weekly resets ${resetLabel(r.weeklyReset)}`, { type: 'check', gameId: r.game.id, itemId: i.id });
    }
    const left = r.daily.filter((x) => !x.done);
    if (left.length && r.dailyReset !== null) {
      push(r.game.id, 'daily', `daily-${r.game.id}`, `${left.length} ${left.length === 1 ? 'daily' : 'dailies'} left in ${name}`, `Resets ${resetTime(r.dailyReset)}`, { type: 'checkAll', gameId: r.game.id, itemIds: left.map((x) => x.id) });
    }
  }

  for (const g of games) {
    const mod = mods[g.id];
    const currency = mod?.events?.currency;
    if (currency) {
      for (const e of listed(build(g.id, state?.eventFeed?.[g.id], state?.events?.[g.id], now), now)) {
        const { stage, by } = nextAction(e, now);
        if (!['play', 'claim', 'shop'].includes(stage) || by - now > 48 * HOUR) continue;
        if (stage === 'shop') {
          // Butikkraden trenger kjent valuta igjen (Yes); ukjent gir bare en detalj i Event rewards, aldri en rad her.
          push(g.id, 'event', `event-shop-${e.id}`, 'Spend event currency', `${e.name} shop closes ${resetLabel(by)}`, { type: 'spent', gameId: g.id, eventId: e.id, name: e.name, end: e.end }, { stage: 'shop' });
          continue;
        }
        if (e.claimed || !Number.isFinite(e.reward) || e.reward <= 0) continue;
        const reward = `${e.reward.toLocaleString('en-GB')} ${currency}`;
        const act = { type: 'claim', gameId: g.id, eventId: e.id };
        if (stage === 'claim') push(g.id, 'event', `event-${e.id}`, `Claim ${e.name} rewards`, `Claim by ${resetLabel(by)} · ${reward}`, act, { stage: 'claim' });
        else if (Number.isFinite(e.claim)) push(g.id, 'event', `event-${e.id}`, `Play ${e.name}`, `Play by ${resetLabel(by)} · Claim by ${resetLabel(e.claim)}`, act, { stage: 'play' });
        else push(g.id, 'event', `event-${e.id}`, `Claim ${e.name}`, `Ends ${resetLabel(by)} · ${reward}`, act, { stage: 'play' }); // uten claim-frist som før (M1)
      }
    }
    const plan = mod?.plan;
    const list = Array.isArray(state?.plan?.[g.id]) ? state.plan[g.id].filter(valid) : [];
    if (plan && list.length && details?.[g.id]) {
      const drops = dropsFor(g, state.doubleDrops, now, state.doubleDropsDemo?.[g.id], list);
      const act = { type: 'link', href: `#/game/${g.id}/plan/upgrades` };
      let preferred = false;
      if (drops.length) {
        for (const it of list) {
          const cost = plan.stepCost(it, details[g.id]);
          if (cost.unknown || !(cost.resin > 0)) continue;
          const groups = dropGroups(it, details[g.id], now, g.checklist.reset);
          const group = groups.find(x => matchGroup(drops, x)?.show);
          if (!group) continue;
          const event = matchGroup(drops, group);
          const who = mod.find?.(it.char)?.name || it.char;
          const title = it.kind === 'level' ? `Level ${who}` : `Farm ${group.source.name} for ${who}`;
          push(g.id, 'upgrade', `upgrade-${g.id}-${it.id}`, title, event.ruleText, act, { badge: 'Double', eventName: event.name });
          preferred = true;
          break;
        }
      }
      if (preferred) continue;
      for (const it of list) {
        const c = plan.stepCost(it, details[g.id]);
        if (it.kind === 'level' || c.unknown || !(c.resin > 0) || !c.days?.length || !domainOpen(now, c.days)) continue;
        const who = mod.find?.(it.char)?.name || it.char;
        // Serienavnet ("Freedom books") kommer fra samme kilde som delt farming; generelt ord bare når serien er ukjent.
        const series = groupBySource([it], details[g.id], now).find((x) => x.source.kind === 'domain')?.source.name;
        const item = series || plan.farmItem || 'materials';
        push(g.id, 'upgrade', `upgrade-${g.id}-${it.id}`, `Farm ${item} for ${who}`, `${cap(item)} are open today`, act);
        break; // ett per spill
      }
    }
  }
  for (const r of collectActions(games, state?.passes, now)) {
    push(r.game.id, 'pass', 'pass:' + r.game.id + ':' + r.id, "Collect today's monthly pass",
      shortGame(r.game) + ' · ' + r.name + '. New day ' + resetTime(r.resetAt) + '.',
      { type: 'pass', gameId: r.game.id, passId: r.id });
  }
  return out.sort((a, b) => b.score - a.score || order[a.game] - order[b.game] || a.title.localeCompare(b.title));
}

// Har appen noe å si noe om ennå? Uten avkrysninger, plan og events skjules kortet helt (førstegangsbruk).
function empty(state, now) {
  const c = read(state?.checklist);
  const noChecks = !Object.keys(c.checks).length && !c.days.length;
  const noPlan = !Object.values(state?.plan || {}).some((p) => Array.isArray(p) && p.length);
  const games = Array.isArray(state?.games) ? state.games : [];
  const noEvents = !games.some((g) => build(g.id, state?.eventFeed?.[g.id], state?.events?.[g.id], now).length);
  return noChecks && noPlan && noEvents && !Object.keys(readPasses(state?.passes, games, now)).length;
}

// { rows (høyst max), more (antall som ikke vises), calm (ingenting haster), hidden (førstegangsbruk) }.
export function doNow(state, mods, now = Date.now(), max = 3, details = {}) {
  if (empty(state, now)) return { rows: [], more: 0, calm: false, hidden: true };
  const all = candidates(state, mods, now, details);
  return { rows: all.slice(0, max), more: Math.max(0, all.length - max), calm: all.length === 0, hidden: false };
}
