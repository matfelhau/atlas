// Ren logikk for samlingstidslinjen: når en karakter ble eid og hvordan. Testes i test/collection.test.mjs.
import { bannerId } from './banners.js';

// Hvordan man fikk karakteren. Bare "lost" (tapt 50/50) kommer aldri av seg selv; brukeren må sette den.
export const HOWS = [['banner', 'Banner'], ['rerun', 'Rerun'], ['standard', 'Standard'], ['event', 'Event'], ['lost', 'Lost 50/50']];
export const howLabel = (how) => (HOWS.find(([k]) => k === how) || [])[1] || null;

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
export const validMonth = (s) => typeof s === 'string' && MONTH.test(s);
export const validHow = (s) => HOWS.some(([k]) => k === s);

// Tidspunkt (ms) -> "YYYY-MM" i lokal tid, så månedsskifter følger brukerens klokke og ikke UTC.
export function monthOf(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return null;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// Når eide brukeren karakteren? char = { gameId, id, rarity, historyId? }.
// sources = { obtained: { gameId: { charId: { date, how } } }, history: { gameId: { key: [{ at }] } }, banners: { gameId: [banner] } }.
// Rekkefølge: manuelt, første build-bilde, banner-periode (bare 5★ på banner), ellers ukjent.
// Gir { month: 'YYYY-MM' | null, source: 'manual' | 'history' | 'banner' | null, how: string | null, at?: ms }.
export function obtainedDate(char, sources = {}) {
  const manual = sources.obtained?.[char.gameId]?.[char.id] || {};
  const how = validHow(manual.how) ? manual.how : null;
  if (validMonth(manual.date)) return { month: manual.date, source: 'manual', how };

  const key = char.historyId ?? char.id;
  const snaps = sources.history?.[char.gameId]?.[key];
  const first = Array.isArray(snaps) ? snaps.map((s) => s?.at).filter(Number.isFinite).sort((a, b) => a - b)[0] : undefined;
  if (first !== undefined) return { month: monthOf(first), source: 'history', how, at: first };

  if (Number(char.rarity) === 5) {
    const id = bannerId(char.id);
    const runs = (sources.banners?.[char.gameId] || []).filter((b) => b?.featured?.includes(id) && Number.isFinite(b.start));
    if (runs.length) {
      const start = Math.min(...runs.map((b) => b.start));
      return { month: monthOf(start), source: 'banner', how: how || 'banner', at: start };
    }
  }
  return { month: null, source: null, how };
}

// Ett element per eid karakter i alle spill. groups: [{ game, characters }] (characterGroups i src/games/).
export function collectionItems(groups, owned, sources, { historyKey } = {}) {
  const items = [];
  for (const { game, characters = [] } of groups) {
    const have = new Set(owned?.[game.id] || []);
    for (const c of characters) {
      if (!have.has(c.id)) continue;
      const char = { gameId: game.id, id: c.id, rarity: c.rarity, historyId: historyKey?.(game.id, c) };
      items.push({ ...char, name: c.name, char: c, game, ...obtainedDate(char, sources) });
    }
  }
  return items;
}

// Grupper på måned, nyeste først; ukjent dato til slutt. Innen en måned: nyeste dato først, så navn.
export function groupByMonth(items) {
  const by = new Map();
  for (const it of items || []) {
    const k = it.month || null;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(it);
  }
  const cmp = (a, b) => (b.at || 0) - (a.at || 0) || String(a.name).localeCompare(String(b.name));
  return [...by.entries()]
    .sort(([a], [b]) => (a === null) - (b === null) || (a < b ? 1 : a > b ? -1 : 0))
    .map(([month, list]) => ({ month, items: list.sort(cmp) }));
}
