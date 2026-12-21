// Small line icons for the side menu (spec 223). One path per icon in a 24 by 24 box, no dependency.
// MenuIcon.jsx draws them; menuFor (workspace.js) and insightsMenu (nav.js) set item.icon from the maps below.

export const ICONS = Object.freeze({
  grid: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
  sun: 'M8 12a4 4 0 1 0 8 0a4 4 0 0 0-8 0z M12 2v2 M12 20v2 M2 12h2 M20 12h2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4',
  lines: 'M4 6h16 M4 12h16 M4 18h10',
  calendar: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M4 10h16 M8 3v4 M16 3v4',
  image: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M4 16l4.5-4.5L14 17l2.5-2.5L20 18 M14 8.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 0 0-3 0z',
  person: 'M8.5 7.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 0 0-7 0z M5 20a7 7 0 0 1 14 0',
  people: 'M5.5 8a3 3 0 1 0 6 0a3 3 0 0 0-6 0z M2.5 19a6 6 0 0 1 12 0 M15.5 5.2a3 3 0 0 1 0 5.6 M17.5 13.6a6 6 0 0 1 4 5.4',
  shield: 'M12 3l7 3v5c0 4.5-3 8-7 10c-4-2-7-5.5-7-10V6z',
  box: 'M4 8l8-4l8 4v8l-8 4l-8-4z M4 8l8 4l8-4 M12 12v8',
  book: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z M5 18a2 2 0 0 1 2-2h12',
  scan: 'M4 8V5a1 1 0 0 1 1-1h3 M16 4h3a1 1 0 0 1 1 1v3 M20 16v3a1 1 0 0 1-1 1h-3 M8 20H5a1 1 0 0 1-1-1v-3 M8 12h8',
  star: 'M12 3.5l2.6 5.4l5.9.8l-4.3 4.1l1 5.9L12 16.9l-5.2 2.8l1-5.9l-4.3-4.1l5.9-.8z',
  checklist: 'M4 6l1.5 1.5L8 5 M4 12l1.5 1.5L8 11 M4 18l1.5 1.5L8 17 M11 6h9 M11 12h9 M11 18h9',
  hexagon: 'M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z',
  flag: 'M6 21V4 M6 4h11l-2 4l2 4H6',
  medal: 'M7 9a5 5 0 1 0 10 0a5 5 0 0 0-10 0z M9 13.2L7.5 21l4.5-2.5l4.5 2.5L15 13.2',
  compass: 'M3 12a9 9 0 1 0 18 0a9 9 0 0 0-18 0z M15.5 8.5l-2 5l-5 2l2-5z',
  trophy: 'M8 4h8v6a4 4 0 0 1-8 0z M8 6H5v1a3 3 0 0 0 3 3 M16 6h3v1a3 3 0 0 1-3 3 M12 14v4 M8.5 20h7',
  columns: 'M4 5h4v14H4z M10 5h4v9h-4z M16 5h4v12h-4z',
  home: 'M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z',
  layers: 'M12 4l8 4l-8 4l-8-4z M4 12l8 4l8-4 M4 16l8 4l8-4',
  bars: 'M5 20v-9 M12 20V4 M19 20v-6',
  gift: 'M4 9h16v4H4z M6 13v7h12v-7 M12 9v11 M12 9C10 9 8 8 8 6.5a2 2 0 0 1 4 0V9 M12 9c2 0 4-1 4-2.5a2 2 0 0 0-4 0',
  target: 'M3 12a9 9 0 1 0 18 0a9 9 0 0 0-18 0z M8 12a4 4 0 1 0 8 0a4 4 0 0 0-8 0z',
  split: 'M12 4v16 M5 8h4v8H5z M15 6h4v12h-4z',
  clock: 'M3 12a9 9 0 1 0 18 0a9 9 0 0 0-18 0z M12 7v5l3 2',
  swap: 'M4 8h14 M15 5l3 3l-3 3 M20 16H6 M9 13l-3 3l3 3',
  sprout: 'M12 20v-8 M12 12c0-3-2-5-6-5c0 3 2 5 6 5z M12 14c0-3 2-5 6-5c0 3-2 5-6 5z',
  map: 'M4 6l5-2l6 2l5-2v14l-5 2l-6-2l-5 2z M9 4v14 M15 6v14',
  bell: 'M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4c0 0 2-1 2-7Z M10 20a2 2 0 0 0 4 0',
  page: 'M6 3h8l4 4v14H6z M14 3v4h4',
});

export const FALLBACK = 'page';

// Game page key -> icon name.
export const PAGE_ICONS = Object.freeze({
  overview: 'grid', today: 'sun', versions: 'lines', journal: 'calendar', gallery: 'image', characters: 'person', teams: 'people',
  gear: 'shield', collection: 'box', codex: 'book', scanner: 'scan', pulls: 'star', plan: 'checklist', endgame: 'hexagon',
  'mode-runs': 'flag', achievements: 'medal', exploration: 'compass', 'hall-of-fame': 'trophy', board: 'columns',
  'home-journal': 'home', collections: 'layers',
});

// Insights view key -> icon name.
export const INSIGHTS_ICONS = Object.freeze({
  report: 'bars', wrapped: 'gift', resolutions: 'target', compare: 'split', timeline: 'clock', shift: 'swap', first30: 'sprout', roadmap: 'map', pulls: 'star',
});

// Settings page key -> icon name.
export const SETTINGS_ICONS = Object.freeze({
  general: 'grid', interface: 'columns', notifications: 'bell', tracking: 'clock', games: 'layers', privacy: 'shield', data: 'box',
});

const own = (obj, key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);

export function iconFor(key, map = PAGE_ICONS) {
  return own(map, key) ? map[key] : FALLBACK;
}

export function iconPath(name) {
  return own(ICONS, name) ? ICONS[name] : ICONS[FALLBACK];
}
