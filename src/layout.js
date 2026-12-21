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
    { id: 'today-list', label: 'Today', size: 'L' },
    { id: 'welcome', label: 'Welcome back', size: 'L' },
    { id: 'status', label: 'Games', size: 'L' },
    { id: 'freshness', label: 'Data freshness', size: 'L' },
    { id: 'calendar', label: 'Month calendar', size: 'L' },
    { id: 'coming', label: 'Coming up', size: 'S' },
    { id: 'rewards', label: 'Event rewards', size: 'S' },
    { id: 'checkin', label: 'Daily check-in', size: 'S' },
    { id: 'pins', label: 'Pinned characters', size: 'S' },
    { id: 'since', label: 'Since last time', size: 'S' },
    { id: 'recents', label: 'Recently viewed', size: 'S' },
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
    { id: 'streaks', label: 'Daily streak', size: 'S' },
    { id: 'when', label: 'When you play', size: 'M' },
    { id: 'records', label: 'Records', size: 'S' },
    { id: 'passes', label: 'Monthly passes', size: 'S' },
    { id: 'time-off', label: 'Time off', size: 'S' },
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
  const merged = shared.migrateList(tab, raw); // merged widgets (electron/layout.cjs) get their new id first
  for (const e of Array.isArray(merged) ? merged : []) {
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

export function hideWidget(homeLayout, tab, id) {
  if (!TABS.includes(tab)) return homeLayout;
  const layout = fromSettings(tab, homeLayout);
  const next = setHidden(layout, id, true);
  return next === layout ? homeLayout : toSettings(homeLayout, tab, next);
}

export const visible = (layout) => layout.filter((e) => !e.hidden);
export const hidden = (layout) => layout.filter((e) => e.hidden);
export const isDefault = (tab, layout) => JSON.stringify(normalize(tab, layout)) === JSON.stringify(defaultLayout(tab));

// Redigeringsutkast: knyttet til fanen det ble startet på ({ tab, layout }), slik at et utkast aldri brukes på en annen fane
// (fanen styres av hashen og kan byttes med tilbake-knapp eller musetaster midt i redigeringen).
export const startDraft = (tab, layout) => ({ tab, layout: normalize(tab, layout) });
export const draftLayout = (draft, tab) => (draft && draft.tab === tab ? draft.layout : null);

// Home › Today har to kolonner: størrelse S er sidekolonnen, M og L er hovedkolonnen (lagret form er uendret).
export const column = (entry) => (entry.size === 'S' ? 'side' : 'main');

// Synlige oppføringer per kolonne i listerekkefølge. `narrow`: `first` (Today-widgeten) flyttes øverst i hovedkolonnen.
// `empty`: ids (Set, array eller funksjon) for widgets som ikke tegner noe; de teller ikke med i `one`.
export function columns(layout, { narrow = false, first = 'today-list', empty = null } = {}) {
  const out = { main: [], side: [] };
  const blank = (id) => (!empty ? false : typeof empty === 'function' ? !!empty(id) : new Set(empty).has(id));
  let lead = null;
  for (const e of visible(layout)) {
    if (narrow && e.id === first) lead = e;
    else out[column(e)].push(e);
  }
  if (lead) out.main.unshift(lead);
  const none = { main: !out.main.some((e) => !blank(e.id)), side: !out.side.some((e) => !blank(e.id)) };
  return { ...out, none, one: none.main || none.side };
}

// Sett kolonnen via størrelse. Samme liste hvis den allerede står i kolonnen (lagret M beholdes).
export function setColumn(layout, id, col) {
  if (col !== 'main' && col !== 'side') return layout;
  const i = at(layout, id);
  if (i < 0 || column(layout[i]) === col) return layout;
  return resize(layout, id, col === 'side' ? 'S' : 'L');
}

// Ett steg opp eller ned blant synlige oppføringer i samme kolonne.
export function shiftIn(layout, id, dir) {
  const from = at(layout, id);
  if (from < 0 || (dir !== -1 && dir !== 1) || layout[from].hidden) return layout;
  const col = column(layout[from]);
  for (let i = from + dir; i >= 0 && i < layout.length; i += dir) {
    if (!layout[i].hidden && column(layout[i]) === col) return move(layout, id, i);
  }
  return layout;
}

// Slipp på en widget: samme plass og samme kolonne som målet.
export function dropOn(layout, id, targetId) {
  const t = at(layout, targetId);
  if (t < 0 || at(layout, id) < 0 || id === targetId) return layout;
  return setColumn(move(layout, id, t), id, column(layout[t]));
}

// Slipp i en kolonne utenfor widgets: sist i lista, i den kolonnen.
export const dropInColumn = (layout, id, col) => setColumn(move(layout, id, layout.length - 1), id, col);
