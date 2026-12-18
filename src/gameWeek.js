import { week, hours, startOfDay, clock } from './time.js';
import { windowOf, lane } from './lanes.js';
import { overview } from './checklist.js';
import { domainOpen, valid } from './upgrades.js';
import { groupBySource } from './sharedFarming.js';
import { summary } from './stamina.js';

export function weekWindow(now) {
  return windowOf(week([], now)[0].day, 7);
}

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const order = ['reset', 'banner-end', 'patch', 'event'];
const total = (days) => days.reduce((sum, d) => sum + d.ms, 0);

export function weekKpis(game, sessions, state, marks, now) {
  const current = week(sessions, now).filter((d) => !d.future);
  const played = total(current);
  const last = total(week(sessions, now, -1).slice(0, current.length));
  const tile = { key: 'played', label: 'Played this week', value: hours(played) };
  if (last) {
    const diff = Math.round((played - last) / last * 100);
    tile.chip = diff === 0 ? { text: 'Same as last week', tone: '' }
      : { text: `${Math.abs(diff)}% ${diff > 0 ? 'more' : 'less'} than last week`, tone: diff > 0 ? 'up' : 'down' };
  }
  const tiles = [tile];
  const tasks = overview([game], state.checklist, now).rows[0]?.weekly || [];
  if (tasks.length) {
    const open = tasks.filter((t) => !t.done);
    tiles.push({ key: 'weekly', label: 'Weekly tasks', value: `${tasks.length - open.length} of ${tasks.length}`,
      note: open.slice(0, 3).map((t) => t.label).join(', ') || 'All done' });
  }
  const today = startOfDay(now);
  const { to } = weekWindow(now);
  const ends = marks.filter((m) => m.day >= today && m.day < to).flatMap((m) => m.items)
    .filter((m) => m.kind === 'event' || m.kind === 'banner-end');
  if (ends.length) tiles.push({ key: 'ending', label: 'Ending this week', value: ends.length,
    note: ends.slice(0, 2).map((e) => e.label).join(', ') });
  return tiles;
}

export function farmLines(mod, plan, details, days) {
  const groups = days.map(() => new Map());
  if (!mod?.plan || !details || !Array.isArray(plan)) return days.map(() => []);
  const fallback = mod.plan.farmItem || 'materials';
  for (const item of plan.filter(valid)) {
    const cost = mod.plan.stepCost(item, details);
    if (cost.unknown || !cost.days?.length) continue;
    const name = mod.find?.(item.char)?.name || item.char;
    const series = groupBySource([item], details, days[0]).find((g) => g.source.kind === 'domain')?.source.name
      || fallback[0].toUpperCase() + fallback.slice(1);
    days.forEach((day, i) => {
      if (!domainOpen(new Date(day).setHours(12), cost.days)) return;
      if (!groups[i].has(series)) groups[i].set(series, new Map());
      groups[i].get(series).set(item.char, mod.label?.(name) || name);
    });
  }
  return groups.map((group) => Array.from(group, ([series, names]) => ({
    series, names: [...names.values()].slice(0, 2), more: Math.max(0, names.size - 2),
  })));
}

export function weekDays(game, mod, state, sessions, details, now, max = 4,
  marks = lane(game, state, now, weekWindow(now)).marks) {
  const days = week(sessions, now);
  const farms = farmLines(mod, state.plan?.[game.id], details, days.map((d) => d.day));
  const stamina = summary(state.stamina?.[game.id], now, game.stamina);
  return days.map(({ day, now: today, future, ms }, index) => {
    const items = marks.find((m) => m.day === day)?.items || [];
    const lines = [...items].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
      .map(({ kind, label, at }) => ({ kind, text: at == null ? label : `${label} ${clock(at)}` }));
    if (today && stamina) lines.push({ kind: 'stamina', text: stamina.text });
    for (const { series, names, more } of farms[index]) {
      lines.push({ kind: 'farm', text: `${series} for ${names.join(', ')}${more ? ` and ${more} more` : ''}` });
    }
    return { day, name: weekdays[index], date: new Date(day).getDate(), today, future, ms,
      lines: lines.slice(0, max), more: Math.max(0, lines.length - max),
      foot: future ? '' : ms ? hours(ms) : today ? 'Not yet' : 'No play' };
  });
}

export function weekEmpty(days) {
  return days.every((d) => !d.lines.length && !d.more && !d.ms);
}
