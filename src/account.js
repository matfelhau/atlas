// Ren logikk for kontokortene på Overview (#91): Resources, Pulls, Showcase og From your plan.
// Bruker bare data Atlas allerede har. Testes i test/account.test.mjs.
import { summary as staminaSummary, reserveSummary } from './stamina.js';
import { overview } from './checklist.js';
import { pityStatus, totalPulls } from './pulls.js';
import { summary as savingsSummary } from './savings.js';
import { rosterRows, sortRows } from './roster.js';
import { valid, domainOpen } from './upgrades.js';

const left = (list) => list.filter((i) => !i.done).length;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// Resources-kortet: stamina-rad og sjekkliste-chips. Null når spillet verken har stamina eller sjekkliste.
// state = { stamina, checklist }. current er null når ingenting er lagret (vises som "Unknown").
export function resources(game, state = {}, now = Date.now()) {
  if (!game) return null;
  const row = game.checklist ? overview([game], state.checklist, now).rows[0] : null;
  if (!game.stamina && !row) return null;
  let stamina = null;
  if (game.stamina) {
    const s = staminaSummary(state.stamina?.[game.id], now, game.stamina);
    stamina = s
      ? { label: game.stamina.name, current: s.current, max: s.max, pct: s.pct, over: s.over, lost: s.lost, reserve: s.reserve, text: s.text, seen: s.seen }
      : { label: game.stamina.name, current: null, max: game.stamina.max, pct: 0, over: false, lost: false, reserve: reserveSummary(null, now, game.stamina), text: '', seen: '' };
  }
  const chips = [];
  if (row?.daily.length) {
    const n = left(row.daily);
    chips.push({ key: 'daily', label: n ? `${plural(n, 'daily', 'dailies')} left` : 'Dailies done', tone: n ? '' : 'up' });
  }
  if (row?.weekly.length) {
    const n = left(row.weekly);
    chips.push({ key: 'weekly', label: n ? `${plural(n, 'weekly task', 'weekly tasks')} left` : 'Weekly tasks done', tone: n ? '' : 'up' });
  }
  return { stamina, chips };
}

// Pulls-kortet for første banner. Null uten pulls i config. pity er null (aldri 0) når telleren mangler.
// state = { pulls, savings }; wishlist = id-er, names = id -> navn. Målraden krever featuren savings og en ønskeliste.
export function pullsCard(game, feats = [], state = {}, wishlist = [], names = {}, now = Date.now(), events = []) {
  const banner = game?.pulls?.banners?.[0];
  if (!banner) return null;
  const value = state.pulls?.[game.id];
  const raw = value?.pity?.[banner.id];
  const status = Number.isFinite(raw) ? pityStatus(raw, banner) : null;
  let target = null;
  if (feats.includes('savings') && Array.isArray(wishlist) && wishlist.length) {
    const t = savingsSummary(game, value, state.savings?.[game.id], wishlist, names, now, undefined, events).targets[0];
    if (t) target = { name: t.name, status: t.now, short: t.short };
  }
  return {
    banner,
    pity: status ? status.pity : null,
    hard: banner.hard,
    pct: status ? status.pct : 0,
    guaranteed: banner.guarantee ? !!value?.guaranteed?.[banner.id] : null,
    have: totalPulls(value?.wallet, game.pulls.rate),
    target,
  };
}

// Showcase: opptil `max` eide karakterer med build, høyest nivå først, så crit value, så navn.
// enkaOf(c) gir build-nøkkelen når den ikke ligger på karakteren (spillmodulens detaljer).
export function showcase(characters, builds, owned, max = 5, enkaOf) {
  const mine = new Set(Array.isArray(owned) ? owned : []);
  const rows = rosterRows(characters, builds, enkaOf ? { enkaOf } : undefined).filter((r) => mine.has(r.id));
  const byName = sortRows(rows, 'name');
  return byName
    .sort((a, b) => (b.level ?? -1) - (a.level ?? -1) || b.cv - a.cv)
    .slice(0, Math.max(0, max))
    .map((r) => ({ id: r.id, name: r.name, level: r.level, cons: r.cons, rarity: r.rarity, element: r.element }));
}

// From your plan: de første `max` gyldige stegene i lagret rekkefølge, med tittel og en linje om kostnad.
// mod = spillmodul med plan { kinds, unit, stepCost }, find(id) og characters. details kan være null (ikke lastet).
export function fromPlan(mod, plan, details, now = Date.now(), max = 2) {
  const p = mod?.plan;
  if (!p || !Array.isArray(plan)) return [];
  return plan.filter(valid).slice(0, Math.max(0, max)).map((item) => {
    const name = mod.find?.(item.char)?.name || item.char;
    const kind = item.kind === 'level' ? 'Level' : p.kinds?.[item.slot]?.[1] || 'Talent';
    const cost = details ? p.stepCost(item, details) : { unknown: true };
    const parts = [cost.unknown || !Number.isFinite(cost.resin) ? 'Cost unknown' : `About ${cost.resin} ${p.unit}`];
    if (!cost.unknown && domainOpen(now, cost.days)) parts.push('Open today');
    return { key: item.id, charId: item.char, title: `${name} ${kind} to ${item.to}`, sub: parts.join('. ') };
  });
}

// Chipen for første ønskelistemål på Pulls-kortet: [tone, tekst]. "Short by n" teller det som mangler i verste fall ved neste
// patch. Mangler det ingenting da, er målet dekket av inntekten fram til patchen, og chipen skal ikke være rød.
const TARGET_CHIP = { covered: ['up', 'Covered'], maybe: ['', 'Possible'], unknown: ['', 'Unknown'] };
export function targetChip(target) {
  if (!target) return [];
  if (target.status === 'short') return target.short > 0 ? ['strong', `Short by ${target.short}`] : ['up', 'Covered by next patch'];
  return TARGET_CHIP[target.status] || TARGET_CHIP.unknown;
}
