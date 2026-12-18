// Ren logikk for Prep-fanen ("Before <Game> X.Y"): samler det som trengs før neste patch.
// Gjenbruker src/savings.js (pulls) og src/upgrades.js (plankø); testes i test/prep.test.mjs.
import { summary, nextPatch, startOfDay, daysBetween } from './savings.js';
import { valid } from './upgrades.js';

// Lokal kalenderdag n dager etter `from`, klokka 12 (unngår sommertidskanter).
const dayAt = (from, n) => { const d = new Date(startOfDay(from)); d.setDate(d.getDate() + n); d.setHours(12); return d.getTime(); };

// Dagene fra og med i dag til og med dagen før patchen: [{ day, weekday (0 = søndag), open: [id], any }].
// Fast dato per dag. På dagen modulen oppgir (openAllDay, f.eks. søndag) er alle kilder åpne; uten openAllDay finnes ingen slik dag; oppgaver uten ukedager (null) kan alltid gjøres.
// Forenkling: dagen regnes i lokal tid, ikke servertid (spillets døgn bytter 04:00).
export function farmStrip(items, costs, from, patchDay, openAllDay) {
  const n = Math.max(0, daysBetween(from, patchDay));
  const out = [];
  for (let i = 0; i < n; i++) {
    const day = dayAt(from, i);
    const weekday = new Date(day).getDay();
    const open = [];
    items.forEach((it, k) => {
      const c = costs[k];
      if (!c?.resin || !c.days?.length) return; // bare boktyper med ukedager vises i stripen
      if (weekday === openAllDay || c.days.includes(weekday)) open.push(it.id);
    });
    out.push({ day, weekday, open, any: open.length > 0 });
  }
  return out;
}

// Alt Prep-fanen viser. state = { game, pulls, settings, wishlist, plan, details, events }, mod = src/games-modul
// (characters, plan). Uten patchdato (eller uten plan-modul) gir den { patch: null } slik at fanen kan si fra.
export function prepSummary(state, mod, now) {
  const game = state?.game;
  const patch = game ? nextPatch(game, now) : null;
  if (!patch || !game.pulls) return { patch: null };
  const names = Object.fromEntries((mod?.characters || []).map((c) => [c.id, c.name]));
  const wishlist = state.wishlist || [];
  const pulls = summary(game, state.pulls, state.settings, wishlist, names, now, undefined, state.events);
  const daysLeft = daysBetween(now, patch.day);

  const plan = mod?.plan;
  const items = plan ? (state.plan || []).filter(valid) : [];
  const costs = plan ? items.map((i) => plan.stepCost(i, state.details)) : [];
  const unknownIds = items.filter((_, k) => costs[k].unknown);
  const need = costs.reduce((s, c) => s + (c.unknown ? 0 : c.resin), 0);
  const available = plan ? plan.perDay * daysLeft : 0;
  const strip = plan ? farmStrip(items, costs, now, patch.day, plan.openAllDay) : [];
  const farm = items.map((it, k) => ({
    id: it.id, char: it.char, resin: costs[k].resin, days: costs[k].days,
    // Antall dager fram til patch der domenet er åpent (alle dager uten ukedager).
    openDays: costs[k].days?.length ? strip.filter((d) => d.open.includes(it.id)).length : daysLeft,
  }));

  const worst = pulls.targets.length ? pulls.targets[pulls.targets.length - 1].worstCum : 0;
  const short = pulls.targets.length ? pulls.targets[pulls.targets.length - 1].short : 0; // null = ukjent
  const unknown = unknownIds.length;
  const resin = { need, available, perDay: plan?.perDay || 0, days: daysLeft, short: Math.max(0, need - available), unknown, enough: unknown === 0 && need <= available };
  const ready = !!(patch && (items.length || wishlist.length) && pulls.have !== null && unknown === 0 && !short && resin.short === 0);

  // Det planen ikke dekker, som korte punkter. Bare det vi faktisk vet: tomme lister og mangler.
  const unit = plan?.unit || 'points';
  const source = plan?.source || 'source';
  const checklist = [];
  if (pulls.have === null) checklist.push({ id: 'wallet', tone: 'warn', text: 'Your pulls are not entered yet, so they are not counted.' });
  if (!wishlist.length) checklist.push({ id: 'wishlist', tone: 'warn', text: 'Your wishlist is empty, so no pulls are counted.' });
  else if (short) checklist.push({ id: 'pulls', tone: 'down', text: `${short} pulls short for the full wishlist by patch day (worst case).` });
  if (!items.length) checklist.push({ id: 'plan', tone: 'warn', text: `The upgrade plan is empty, so no ${unit} is counted.` });
  else if (resin.short > 0) checklist.push({ id: 'resin', tone: 'down', text: `${resin.short} ${unit} short of the queue by patch day.` });
  if (unknown) checklist.push({ id: 'unknown', tone: 'warn', text: `${unknown} ${unknown === 1 ? 'upgrade has' : 'upgrades have'} no cost data yet: ${unknownIds.map((i) => mod?.find?.(i.char)?.name || i.char).join(', ')}.` });
  for (const f of farm) if (f.resin > 0 && f.openDays === 0) checklist.push({ id: `days-${f.id}`, tone: 'down', text: `${mod?.find?.(f.char)?.name || f.char}: the ${source} is not open on any day before the patch.` });
  if (plan?.notCounted) checklist.push({ id: 'other', tone: '', text: `Not counted: ${plan.notCounted}.` });

  return { patch, daysLeft, ready, pulls: { have: pulls.have, byPatch: pulls.byPatch, worst, short, targets: pulls.targets }, resin, farm, strip, checklist };
}

const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// "Thu 24 Dec": fast engelsk format uavhengig av systemets locale.
export const shortDate = (t) => { const d = new Date(t); return `${DAY_LONG[d.getDay()].slice(0, 3)} ${d.getDate()} ${MONTH[d.getMonth()]}`; };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Teksten i toppkortet: etikett, overskrift, statuschips og én forklaringslinje. Rene tekster uten spillord:
// ord som "talent books" og "resin" kommer fra modulen (plan.farmItem, plan.unit); uten dem brukes nøytrale ord.
// Returnerer null uten patchdato. `summary` er resultatet av prepSummary, `game` gir navn (short/name).
export function prepHeadline(summary, mod, now, game) {
  if (!summary?.patch) return null;
  const plan = mod?.plan;
  const item = plan?.farmItem || 'materials';
  const unit = plan?.unit || 'points';
  const version = summary.patch.version;
  const patchName = version ? `${game?.short || game?.name || 'game'} ${version}`.trim() : 'next patch';
  const patchDate = shortDate(summary.patch.day);
  const farmDays = summary.strip.filter((d) => d.any);
  const next = farmDays[0] || null;
  const gap = next ? daysBetween(now, next.day) : null;
  // Samme uke: "Thursday". Lenger fram: "Thu 24 Dec" så det ikke blir tvetydig.
  const when = next == null ? '' : gap === 0 ? 'today' : gap === 1 ? 'tomorrow' : gap < 7 ? `on ${DAY_LONG[next.weekday]}` : `on ${shortDate(next.day)}`;
  const planEmpty = !summary.farm.length;
  const pullsShort = summary.pulls.short || 0;
  const pullsUnknown = summary.pulls.have === null;
  const resinShort = summary.resin.short;
  const matUnknown = summary.resin.unknown || 0;

  const chips = [];
  if (pullsShort > 0) chips.push({ id: 'pulls', tone: 'gold', text: `Pulls · short by ${pullsShort}` });
  else if (pullsUnknown) chips.push({ id: 'pulls', tone: '', text: 'Pulls · unknown' });
  else if (summary.pulls.targets.length) chips.push({ id: 'pulls', tone: 'up', text: 'Pulls · on track' });
  else chips.push({ id: 'pulls', tone: '', text: 'Pulls · no wishlist' });
  if (planEmpty) chips.push({ id: 'materials', tone: '', text: 'Materials · no plan' });
  else if (resinShort > 0) chips.push({ id: 'materials', tone: 'down', text: `Materials · short by ${resinShort.toLocaleString('en-GB')} ${unit}` });
  else if (matUnknown > 0) chips.push({ id: 'materials', tone: '', text: `Materials · ${matUnknown} unknown` });
  else if (farmDays.length) chips.push({ id: 'materials', tone: 'gold', text: `Materials · ${farmDays.length} farm day${farmDays.length === 1 ? '' : 's'} left` });
  else chips.push({ id: 'materials', tone: 'up', text: summary.ready ? 'Materials · ready' : 'Materials · on track' });
  const gaps = pullsUnknown || matUnknown > 0;

  let headline;
  if (next && !planEmpty) headline = `Farm ${item} ${when}`;
  else if (!planEmpty && resinShort > 0) headline = `Plan more ${unit} before ${version || 'the patch'}`;
  else if (pullsShort > 0) headline = `Save more pulls before ${version || 'the patch'}`;
  else if (gaps) headline = `Fill in the gaps before ${version || 'the patch'}`;
  else if (planEmpty) headline = `Nothing planned for ${version || 'the patch'} yet`;
  else if (summary.ready) headline = `You're ready for ${version || 'the patch'}`;
  else headline = `Nothing left to prepare for ${version || 'the patch'}`;

  const parts = [];
  if (next && !planEmpty) {
    const more = farmDays.length - 1;
    parts.push(`${shortDate(next.day)} is the next ${plan?.farmItem ? `${plan.farmItem.replace(/s$/, '')} day` : 'farm day'}, ${more ? `with ${more} more before ${patchDate}` : `the only one before ${patchDate}`}.`);
  } else if (planEmpty) parts.push('Add upgrades on the Plan tab to see what to farm.');
  else if (!resinShort && !pullsShort && !gaps) parts.push(`Everything in your plan is ready before ${patchDate}.`);
  if (!planEmpty && resinShort > 0) parts.push(`The queue is ${resinShort.toLocaleString('en-GB')} ${unit} short by patch day.`);
  if (pullsShort > 0) parts.push(`Pulls are ${pullsShort} short for the full wishlist (worst case).`);
  if (pullsUnknown) parts.push('Your pulls are not entered yet, so they are not counted.');
  if (matUnknown > 0) parts.push(`${matUnknown} ${matUnknown === 1 ? 'upgrade has' : 'upgrades have'} no cost data yet.`);
  if (!summary.pulls.targets.length) parts.push('Your wishlist is empty, so no pulls are counted.');

  return {
    label: `Before ${patchName} · ${patchDate}`,
    headline,
    days: summary.daysLeft,
    chips,
    note: parts.join(' '),
    legend: next ? cap(item) : null,
    nextFarm: next ? shortDate(next.day) : null,
  };
}

// Dagboksene i stripen: én per dag fram til patchen, og en siste for patchdagen.
export function stripCells(summary, now) {
  if (!summary?.patch) return [];
  const first = summary.strip.find((d) => d.any);
  const cells = summary.strip.map((d) => {
    const dt = new Date(d.day);
    return { key: d.day, letter: DAY_LONG[d.weekday][0], num: String(dt.getDate()), farm: d.any, today: daysBetween(now, d.day) === 0, next: d === first, patch: false, title: `${shortDate(d.day)}: ${d.any ? 'farm day' : 'nothing to farm'}` };
  });
  cells.push({ key: 'patch', letter: DAY_LONG[new Date(summary.patch.day).getDay()][0], num: summary.patch.version || 'Patch', farm: false, today: false, next: false, patch: true, title: `${shortDate(summary.patch.day)}: patch` });
  return cells;
}
