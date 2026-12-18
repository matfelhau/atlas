import { uiDate } from './labels.js';
// Ren logikk for "Compare": en build mot et eldre bilde (state.history) eller mot en annen karakter.
// Testes i test/compare.test.mjs. Stat-navn og formatering gjenbrukes fra character.js.
import { statList, mainStats, setBonuses } from './character.js';
import { buildCritValue } from './roster.js';

export const COMPARE_TAB = ['compare', 'Compare'];

const ELEMENT_KEY = { Pyro: 'pyro', Hydro: 'hydro', Anemo: 'anemo', Electro: 'electro', Dendro: 'dendro', Cryo: 'cryo', Geo: 'geo' };
const round = (v) => Math.round(v * 10) / 10;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Rad for et tall: dir er up/down/same, eller changed når en av sidene mangler.
function numRow(key, label, before, after, fmt) {
  const b = num(before);
  const a = num(after);
  if (b === null && a === null) return null;
  if (b === null || a === null) return { key, label, before: b, after: a, delta: null, dir: 'changed', fmt };
  const delta = round(a - b);
  return { key, label, before: b, after: a, delta, dir: delta > 0 ? 'up' : delta < 0 ? 'down' : 'same', fmt };
}

// Rad for tekst (våpen, sett, hovedstat): changed eller same. Uten verdi på begge sider utelates raden.
function textRow(key, label, before, after) {
  if (before == null && after == null) return null;
  return { key, label, before: before ?? null, after: after ?? null, delta: null, dir: before === after ? 'same' : 'changed', fmt: 'text' };
}

const talentsOf = (b) => (Array.isArray(b?.talents) ? b.talents : b?.skills ? Object.values(b.skills) : null);

// Settbonusene som tekst ("Emblem of Severed Fate 4"), og som id-nøkkel så sett uten navn ikke blir like.
function setText(b, sets) {
  const list = setBonuses(b.relics, sets, b.sets);
  return list.length ? { text: list.map((s) => `${s.name} ${s.pieces}`).join(' + '), id: list.map((s) => `${s.id}x${s.pieces}`).join('+') } : null;
}

// Forskjellen mellom to builds: [{ key, label, before, after, delta, dir, fmt }].
// a = før (eldre bilde eller den andre karakteren), b = etter. Gir [] hvis en av dem mangler.
// opts: { element, weapons, sets } for elementskade, våpennavn og settnavn.
export function diffBuilds(a, b, { element, weapons = {}, sets = {} } = {}) {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return [];
  const rows = [];
  const push = (r) => r && rows.push(r);
  const eKey = ELEMENT_KEY[element] || 'physical';
  const keys = ['hp', 'atk', 'def', 'em', 'cr', 'cd', 'er', eKey];
  const labels = statList({}, element).map(([l]) => l);
  keys.forEach((k, i) => push(numRow(`stat:${k}`, labels[i], a.stats?.[k], b.stats?.[k], ['cr', 'cd', 'er'].includes(k) || i === 7 ? 'pct' : 'flat')));
  push(numRow('cv', 'Crit value', a.relics?.length ? buildCritValue(a) : null, b.relics?.length ? buildCritValue(b) : null, 'cv'));
  push(numRow('level', 'Level', a.level, b.level, 'int'));
  push(numRow('cons', 'Cons.', a.cons, b.cons, 'cons'));
  const ta = talentsOf(a);
  const tb = talentsOf(b);
  ['Normal', 'Skill', 'Burst'].forEach((l, i) => push(numRow(`talent:${i}`, l, ta?.[i], tb?.[i], 'int')));
  const name = (w) => (w ? weapons[w.id]?.name || w.name || 'Weapon' : null);
  push(textRow('weapon', 'Weapon', name(a.weapon) && `${name(a.weapon)} R${a.weapon.refinement ?? 1}`, name(b.weapon) && `${name(b.weapon)} R${b.weapon.refinement ?? 1}`));
  const sa = setText(a, sets);
  const sb = setText(b, sets);
  const set = textRow('set', 'Set', sa?.text, sb?.text);
  if (set && (sa?.id || null) !== (sb?.id || null)) set.dir = 'changed';
  else if (set) set.dir = 'same';
  push(set);
  const ma = mainStats(a.relics);
  const mb = mainStats(b.relics);
  ma.forEach((m, i) => push(textRow(`main:${m.slot}`, m.label, m.stat === '–' ? null : m.stat, mb[i].stat === '–' ? null : mb[i].stat)));
  return rows;
}

// Bare det som er endret (til "What changed").
export const changes = (rows) => rows.filter((r) => r.dir !== 'same');

// Bilder for en karakter, nyeste først. ids: spillets id og eventuelle alternative id-er.
export function snapshotsFor(history, ids) {
  const out = [];
  for (const id of ids || []) for (const s of history?.[id] || []) if (s && s.build && Number.isFinite(s.at)) out.push(s);
  return out.sort((x, y) => y.at - x.at);
}

// Dato for et bilde, i lokal tid ("3 Nov 2026").
export const snapDate = (at) => uiDate(at, { day: 'numeric', month: 'short', year: 'numeric' });

// Fanen vises bare når det er noe å sammenligne med: minst to bilder, eller en annen karakter med build.
export const canCompare = (snapshots, others) => (snapshots?.length || 0) >= 2 || (others || 0) > 0;

// Tallet slik det vises i tabellen.
export function formatValue(v, fmt) {
  if (v == null) return '–';
  if (fmt === 'text') return String(v);
  if (fmt === 'pct') return `${v.toFixed(1)}%`;
  if (fmt === 'cons') return `C${v}`;
  if (fmt === 'cv') return v.toFixed(1);
  return Math.round(v).toLocaleString('en-US');
}
export const formatDelta = (v, fmt) => (v == null ? '' : formatValue(Math.abs(v), fmt === 'cons' ? 'int' : fmt));
