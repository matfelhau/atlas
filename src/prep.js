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

// Alt Prep-fanen viser. state = { game, pulls, settings, wishlist, plan, details }, mod = src/games-modul
// (characters, plan). Uten patchdato (eller uten plan-modul) gir den { patch: null } slik at fanen kan si fra.
export function prepSummary(state, mod, now) {
  const game = state?.game;
  const patch = game ? nextPatch(game, now) : null;
  if (!patch || !game.pulls) return { patch: null };
  const names = Object.fromEntries((mod?.characters || []).map((c) => [c.id, c.name]));
  const wishlist = state.wishlist || [];
  const pulls = summary(game, state.pulls, state.settings, wishlist, names, now);
  const daysLeft = daysBetween(now, patch.day);

  const plan = mod?.plan;
  const items = plan ? (state.plan || []).filter(valid) : [];
  const costs = plan ? items.map((i) => plan.stepCost(i, state.details)) : [];
  const need = costs.reduce((s, c) => s + c.resin, 0);
  const available = plan ? plan.perDay * daysLeft : 0;
  const strip = plan ? farmStrip(items, costs, now, patch.day, plan.openAllDay) : [];
  const farm = items.map((it, k) => ({
    id: it.id, char: it.char, resin: costs[k].resin, days: costs[k].days,
    // Antall dager fram til patch der domenet er åpent (alle dager uten ukedager).
    openDays: costs[k].days?.length ? strip.filter((d) => d.open.includes(it.id)).length : daysLeft,
  }));

  const worst = pulls.targets.length ? pulls.targets[pulls.targets.length - 1].worstCum : 0;
  const short = pulls.targets.length ? pulls.targets[pulls.targets.length - 1].short : 0;
  const resin = { need, available, perDay: plan?.perDay || 0, days: daysLeft, short: Math.max(0, need - available), enough: need <= available };

  // Det planen ikke dekker, som korte punkter. Bare det vi faktisk vet: tomme lister og mangler.
  const unit = plan?.unit || 'points';
  const source = plan?.source || 'source';
  const checklist = [];
  if (!wishlist.length) checklist.push({ id: 'wishlist', tone: 'warn', text: 'Your wishlist is empty, so no pulls are counted.' });
  else if (short) checklist.push({ id: 'pulls', tone: 'down', text: `${short} pulls short for the full wishlist by patch day (worst case).` });
  if (!items.length) checklist.push({ id: 'plan', tone: 'warn', text: `The upgrade plan is empty, so no ${unit} is counted.` });
  else if (!resin.enough) checklist.push({ id: 'resin', tone: 'down', text: `${resin.short} ${unit} short of the queue by patch day.` });
  for (const f of farm) if (f.resin > 0 && f.openDays === 0) checklist.push({ id: `days-${f.id}`, tone: 'down', text: `${mod?.find?.(f.char)?.name || f.char}: the ${source} is not open on any day before the patch.` });
  if (plan?.notCounted) checklist.push({ id: 'other', tone: '', text: `Not counted: ${plan.notCounted}.` });

  return { patch, daysLeft, pulls: { have: pulls.have, byPatch: pulls.byPatch, worst, short, targets: pulls.targets }, resin, farm, strip, checklist };
}
