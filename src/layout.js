import shared from '../electron/layout.cjs';

// Ren logikk for "Edit layout" på Home: rekkefølge, størrelse (S/M/L) og skjulte widgets per fane.
// Testes i test/layout.test.mjs. Validering og lagring er delt med main (electron/layout.cjs).
// En oppføring er { id, size, hidden }. Rekkefølgen i lista er rekkefølgen på siden.

export const SIZES = shared.SIZES;
// Kolonner av 3 som hver størrelse tar på Home-rutenettet.
export const SPAN = { S: 1, M: 2, L: 3 };

// Widget-katalogen per fane: standard rekkefølge og størrelse.
export const WIDGETS = {
  today: [
    { id: 'streak-warning', label: 'Streak warning', size: 'L' },
    { id: 'welcome', label: 'Welcome back', size: 'L' },
    { id: 'round', label: 'Daily round', size: 'M' },
    { id: 'since', label: 'Since last time', size: 'M' },
    { id: 'next24', label: 'Next 24 hours', size: 'S' },
    { id: 'pins', label: 'Pinned characters', size: 'L' },
    { id: 'recents', label: 'Recently viewed', size: 'M' },
    { id: 'favourites', label: 'Favourite games', size: 'S' },
    { id: 'status', label: 'Games', size: 'L' },
    { id: 'checklist', label: 'Checklist', size: 'L' },
    { id: 'stamina', label: 'Stamina', size: 'S' },
    { id: 'checkin', label: 'Daily check-in', size: 'S' },
    { id: 'coming', label: 'Coming up', size: 'S' },
    { id: 'rewards', label: 'Event rewards', size: 'S' },
    { id: 'calendar', label: 'Month calendar', size: 'L' },
  ],
  week: [
    { id: 'kpis', label: 'Key numbers', size: 'L' },
    { id: 'pull-savings', label: 'Pull savings', size: 'L' },
    { id: 'pull-runway', label: 'Pull runway', size: 'L' },
    { id: 'lanes', label: 'Reset lanes', size: 'L' },
    { id: 'games', label: 'Games', size: 'L' },
    { id: 'shelf', label: 'Game shelf', size: 'L' },
    { id: 'version-diary', label: 'Version diary', size: 'L' },
    { id: 'week', label: 'This week', size: 'M' },
    { id: 'when', label: 'When you play', size: 'M' },
    { id: 'streaks', label: 'Daily streak', size: 'S' },
    { id: 'passes', label: 'Monthly passes', size: 'S' },
    { id: 'time-off', label: 'Time off', size: 'S' },
    { id: 'records', label: 'Records', size: 'S' },
    { id: 'wrapped', label: 'Wrapped', size: 'S' },
  ],
};

export const TABS = Object.keys(WIDGETS);
export const label = (tab, id) => WIDGETS[tab]?.find((w) => w.id === id)?.label ?? id;

export function defaultLayout(tab) {
  return (WIDGETS[tab] || []).map((w) => ({ id: w.id, size: w.size, hidden: false }));
}

// Gjør hva som helst om til et gyldig oppsett: ukjente id-er og dubletter droppes, ugyldig størrelse
// får standard, og nye widgets som ikke er lagret legges til bakerst i standard rekkefølge.
export function normalize(tab, raw) {
  const catalog = WIDGETS[tab] || [];
  const known = new Map(catalog.map((w) => [w.id, w]));
  const seen = new Set();
  const out = [];
  for (const e of Array.isArray(raw) ? raw : []) {
    if (!e || typeof e !== 'object' || !known.has(e.id) || seen.has(e.id)) continue;
    seen.add(e.id);
    out.push({ id: e.id, size: SIZES.includes(e.size) ? e.size : known.get(e.id).size, hidden: e.hidden === true });
  }
  for (const w of catalog) if (!seen.has(w.id)) out.push({ id: w.id, size: w.size, hidden: false });
  return out;
}

// Oppsettet for en fane fra settings-verdien (homeLayout).
export const fromSettings = (tab, homeLayout) => normalize(tab, homeLayout?.[tab]);

// Ny settings-verdi med fanens oppsett byttet ut; andre faner beholdes.
export function toSettings(homeLayout, tab, layout) {
  const base = homeLayout && typeof homeLayout === 'object' && !Array.isArray(homeLayout) ? homeLayout : {};
  return { ...base, [tab]: normalize(tab, layout) };
}

const at = (layout, id) => layout.findIndex((e) => e.id === id);

// Flytt en widget til en plass (0-basert, begrenses til lista). Samme liste hvis ingenting endres.
export function move(layout, id, to) {
  const from = at(layout, id);
  if (from < 0 || !Number.isInteger(to)) return layout;
  const target = Math.max(0, Math.min(layout.length - 1, to));
  if (target === from) return layout;
  const next = layout.slice();
  const [item] = next.splice(from, 1);
  next.splice(target, 0, item);
  return next;
}

// Ett steg opp (-1) eller ned (+1) blant widgets som vises; skjulte hoppes over.
export function shift(layout, id, dir) {
  const from = at(layout, id);
  if (from < 0 || (dir !== -1 && dir !== 1) || layout[from].hidden) return layout;
  for (let i = from + dir; i >= 0 && i < layout.length; i += dir) {
    if (!layout[i].hidden) return move(layout, id, i);
  }
  return layout;
}

export function resize(layout, id, size) {
  if (!SIZES.includes(size)) return layout;
  const i = at(layout, id);
  if (i < 0 || layout[i].size === size) return layout;
  return layout.map((e, j) => (j === i ? { ...e, size } : e));
}

export function setHidden(layout, id, hidden) {
  const i = at(layout, id);
  if (i < 0 || layout[i].hidden === !!hidden) return layout;
  return layout.map((e, j) => (j === i ? { ...e, hidden: !!hidden } : e));
}

export const visible = (layout) => layout.filter((e) => !e.hidden);
export const hidden = (layout) => layout.filter((e) => e.hidden);
export const isDefault = (tab, layout) => JSON.stringify(normalize(tab, layout)) === JSON.stringify(defaultLayout(tab));

// Redigeringsutkast: knyttet til fanen det ble startet på ({ tab, layout }), slik at et utkast aldri brukes på en annen fane
// (fanen styres av hashen og kan byttes med tilbake-knapp eller musetaster midt i redigeringen).
export const startDraft = (tab, layout) => ({ tab, layout: normalize(tab, layout) });
export const draftLayout = (draft, tab) => (draft && draft.tab === tab ? draft.layout : null);
