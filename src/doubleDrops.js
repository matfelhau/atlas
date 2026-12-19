import notices from '../electron/doubledrops.cjs';
import checklist from '../electron/checklist.cjs';
import { resetLabel } from './checklist.js';
import { DOMAIN_RUN, stepCost } from './upgrades.js';
import { groupBySource } from './sharedFarming.js';

export const { activeEvents } = notices;

export function usedToday(stored, game, eventId, now) {
  const row = stored?.[game?.id]?.[eventId];
  return row && row.day === checklist.gameDay(now, game?.checklist?.reset) ? row.used : null;
}

export function matchGroup(events, group) {
  if (!group.items?.length || (group.source.kind === 'domain' && !group.openToday)) return null;
  let first = null;
  for (const e of events) {
    if (e.source !== group.source.kind || (e.sourceIds && !e.sourceIds.includes(group.source.id))) continue;
    if (!first || e.endAt < first.endAt) first = e;
  }
  return first;
}

export function badgeFor(event, used) {
  const cap = event.dailyCap;
  const left = cap !== null && Number.isInteger(used) && used >= 0 && used <= cap ? cap - used : null;
  const until = resetLabel(event.endAt - 1, event.reset.utcOffset * 60);
  const quota = cap === null ? '' : left === null ? ` Up to ${cap} a day.` : ` ${left} of ${cap} left today.`;
  const ruleText = left === 0 ? 'All double runs used today.' : `Double drops until ${until}.${quota}`;
  return { show: left !== 0, left, ruleText };
}

export function dropsFor(game, stored, now, sample, queue) {
  const actual = activeEvents(game, now);
  const showSample = sample && sample.gameId === game?.id && notices.isSamplePlan(queue) && !actual.length;
  const events = showSample ? activeEvents({ ...game, doubleDrops: [sample] }, now) : actual;
  return events.map(event => {
    const count = usedToday(stored, game, event.id, now);
    const used = Number.isInteger(count) && count >= 0 && event.dailyCap !== null && count <= event.dailyCap ? count : null;
    return { ...event, used, ...badgeFor(event, used) };
  });
}

export function dropGroups(item, details, now, reset) {
  const server = reset && { reset: reset.hour, offset: reset.utcOffset };
  return groupBySource([item], details, now, server);
}

export function doubleSavings(queue, details, event, used, now, events = [event], costs = queue.map(i => stepCost(i, details))) {
  const { left } = badgeFor(event, used);
  const later = checklist.dayNum(event.endAt - 1, event.reset) - checklist.dayNum(now, event.reset);
  const k = left && now >= event.startAt && now < event.endAt ? left + later * event.dailyCap : 0;
  let available = k;
  const saved = queue.map((item, i) => {
    if (!available || costs[i].unknown) return 0;
    let runs = 0;
    for (const group of dropGroups(item, details, now, event.reset)) {
      if (matchGroup(events, group)?.id === event.id) runs += group.runs;
    }
    const usedRuns = Math.min(available, Math.floor(runs / 2));
    available -= usedRuns;
    return usedRuns * DOMAIN_RUN;
  });
  return { known: left !== null, k, saved };
}

export function adjustCosts(costs, saved) {
  return costs.map((c, i) => c.unknown || !saved[i] ? c : { ...c, resin: Math.max(0, c.resin - saved[i]) });
}

export function planDrops(queue, details, costs, game, stored, now, sample) {
  const events = dropsFor(game, stored, now, sample, queue);
  const notes = [];
  if (!events.length) return { costs, notes };
  const groups = groupBySource(queue, details, now, { reset: game.checklist.reset.hour, offset: game.checklist.reset.utcOffset });
  const matches = new Set(groups.map(group => matchGroup(events, group)));
  for (const event of events) {
    if (!event.show || !matches.has(event)) continue;
    const { known, saved } = doubleSavings(queue, details, event, event.used, now, events, costs);
    if (!known) {
      const hint = event.dailyCap === null ? '' : ' Set Used today in By source.';
      notes.push('Double runs are not counted in the finish dates.' + hint);
      continue;
    }
    const counted = saved.reduce((a, b) => a + b, 0) / DOMAIN_RUN;
    costs = adjustCosts(costs, saved);
    notes.push(`Finish dates count ${counted} double runs from ${event.name}.`);
  }
  return { costs, notes: [...new Set(notes)] };
}
