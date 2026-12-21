// Book days (docs/specs/185.md): which weekday each book domain in the upgrade plan is open. Pure functions, tested in
// test/farm-days.test.mjs. Grouping, characters, sums, runs and resin all come from groupBySource.
import { groupBySource } from './sharedFarming.js';
import { valid, stepCost, serverDay, domainOpen, weekdayOf, SERVER } from './upgrades.js';

const DAY = 86400000;
const HOUR = 3600000;
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEK = [1, 2, 3, 4, 5, 6, 0];

export const serverOf = (game) => {
  const reset = game?.checklist?.reset;
  return reset ? { reset: reset.hour, offset: reset.utcOffset } : SERVER;
};

// A step with unknown cost is in no row (it is counted separately), also when some of its levels are known.
const known = (queue, details) => (queue || []).filter((i) => valid(i) && !stepCost(i, details).unknown);

export function bookGroups(queue, details, now = Date.now(), server = SERVER) {
  return groupBySource(known(queue, details), details, now, server)
    .filter((g) => g.source.kind === 'domain')
    .map((g) => {
      const days = new Set((details?.materials?.[g.items[0].materialId]?.days || []).filter((d) => DAY_NAMES.includes(d))).size;
      return { ...g, known: !days ? 'unknown' : days === 7 ? 'any' : 'days' };
    });
}

export function farmGrid(groups, now, server = SERVER) {
  const today = weekdayOf(serverDay(now, server));
  const times = [];
  for (let i = 0; i < 7; i++) times[weekdayOf(serverDay(+now + i * DAY, server))] = +now + i * DAY;
  return {
    cols: WEEK.map((weekday) => ({ weekday, today: weekday === today })),
    rows: groups.map((g) => ({
      id: g.source.id,
      name: g.source.name,
      chars: g.chars,
      known: g.known,
      cells: WEEK.map((d) => g.known !== 'unknown' && domainOpen(times[d], g.source.weekdays, server)),
    })),
  };
}

export function farmToday(groups, now, server = SERVER) {
  const days = groups.filter((g) => g.known !== 'unknown').map((g) => {
    let wait = 0;
    while (wait < 7 && !domainOpen(+now + wait * DAY, g.source.weekdays, server)) wait++;
    return { g, wait };
  });
  const closed = days.filter((d) => d.wait > 0);
  const soonest = Math.min(...closed.map((d) => d.wait));
  return {
    open: days.filter((d) => d.wait === 0).map((d) => d.g),
    next: closed.length ? { weekday: weekdayOf(serverDay(+now + soonest * DAY, server)), groups: closed.filter((d) => d.wait === soonest).map((d) => d.g) } : null,
    unknown: groups.filter((g) => g.known === 'unknown'),
  };
}

export function stepsFor(queue, groupId, details, now = Date.now(), server = SERVER) {
  return known(queue, details).filter((item) => bookGroups([item], details, now, server).some((g) => g.source.id === groupId));
}

export function unknownSteps(queue, details, cost = stepCost) {
  return (queue || []).filter((i) => valid(i) && cost(i, details).unknown).length;
}

export function dayChange(now, server = SERVER) {
  return (serverDay(now, server) + 1) * DAY - (server.offset - server.reset) * HOUR;
}

export function todayLines(today, nameOf, max = 3, maxNames = 2) {
  const lines = (today?.open || []).slice(0, max).map((g) => ({
    series: g.source.name,
    names: g.chars.slice(0, maxNames).map(nameOf),
    more: Math.max(0, g.chars.length - maxNames),
  }));
  const next = !lines.length && today?.next ? { weekday: today.next.weekday, series: today.next.groups[0].source.name } : null;
  return { lines, next };
}

// Everything the page draws. Material names are added to the groups and steps here, so the views need no data file.
export function farmData(queue, details, now = Date.now(), server = SERVER) {
  const named = (items) => items.map((i) => ({ ...i, name: details?.materials?.[i.materialId]?.name || `Material ${i.materialId}` }));
  const groups = bookGroups(queue, details, now, server).map((g) => ({ ...g, items: named(g.items) }));
  const steps = Object.fromEntries(groups.map((g) => [g.source.id, stepsFor(queue, g.source.id, details, now, server).map((item) => ({
    ...item,
    mats: named(bookGroups([item], details, now, server).find((x) => x.source.id === g.source.id).items),
  }))]));
  return {
    grid: farmGrid(groups, now, server),
    today: farmToday(groups, now, server),
    steps,
    unknown: unknownSteps(queue, details),
    changeAt: dayChange(now, server),
    empty: !groups.length,
  };
}
