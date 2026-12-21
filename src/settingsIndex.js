// Seksjoner og søk i innstillinger (ren logikk, testes i test/settings-index.test.mjs).
import { SETTINGS_MENU, SETTINGS_SECTIONS } from './nav.js';
import { iconFor, SETTINGS_ICONS } from './menuIcons.js';

export const GALLERY_ROW = {
  id: 'auto-shots', section: 'games', title: 'Automatic screenshots at highlights',
  text: 'Saves one picture of the game window at a 5★ pull or an endgame result, in its own Atlas folder. Screen only. Atlas never reads game memory, never injects anything and never presses keys for you. Your UID may be visible in the pictures.',
};

export const SECTION_LABELS = {
  general: 'General',
  tracking: 'Tracking',
  interface: 'Interface',
  notifications: 'Notifications',
  privacy: 'Privacy',
  games: 'Games',
  data: 'Data',
};

// Rader som ikke ligger i Settings.jsx selv (varsel-siden har egne rader), slik at søk finner dem.
export const EXTRA_ROWS = [
  { id: 'notify-types', section: 'notifications', title: 'Notification settings', text: 'Bell and Windows popups per type, quiet hours, muted games' },
  { id: 'privacy', section: 'privacy', title: 'Privacy', text: 'Who can see your status, play time, characters and UID: Nobody, Groups or Friends. Preview what a friend would see.' },
  { id: 'tracking-rules', section: 'tracking', title: 'Tracking rules', text: 'What counts as playing: join short breaks, minimum session, idle timeout. Preview on your last 30 days and tracked programs' },
  // Day starts at lives inside the Server and resets panel (spec 194); a hit here shows that row.
  { id: 'day-starts', section: 'games', title: 'Day starts at', text: 'The hour your day starts for play time. Set it under Server and resets.' },
  { id: 'add-game', section: 'games', title: 'Add game', text: 'Add your own game from a template: gacha, life-sim or play time only' },
  { id: 'find-installed', section: 'games', title: 'Find installed games', text: 'Look for Steam, Epic and HoYoPlay games on this PC' },
];

const norm = (s) => String(s ?? '').toLowerCase();

// Rader hvor tittel eller tekst inneholder alle ordene i søket. Tomt søk: alle. Rekkefølgen beholdes.
export function filterRows(rows, query) {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  return rows.filter((r) => {
    const hay = `${norm(r.title)} ${norm(r.text)}`;
    return words.every((w) => hay.includes(w));
  });
}

// Radene søket treffer, hentet fra radene slik de er nå (kontrollene må vise gjeldende verdi).
// Treff på et søkealias (bare i søket) viser raden som har innstillingen.
export function searchHits(rows, query, alias = {}) {
  const ids = new Set(filterRows(rows, query).map((r) => alias[r.id] || r.id));
  return rows.filter((r) => ids.has(r.id) && !alias[r.id]);
}

// Antall treff per seksjon (for tallene i menyen).
export function countBySection(rows) {
  const out = {};
  for (const r of rows) out[r.section] = (out[r.section] || 0) + 1;
  return out;
}

// Hvilken seksjon søket skal hoppe til: bli der du er hvis den har treff, ellers første seksjon med treff.
export function jumpSection(hits, current, order) {
  if (!hits.length || hits.some((r) => r.section === current)) return current;
  return order.find((s) => hits.some((r) => r.section === s)) || current;
}

// Sidemenyen i Settings, i samme form som de andre sidemenyene. count bare når søket har treff på siden.
// En side som ikke står i noen seksjon i SETTINGS_MENU havner i den siste, så ingen side faller ut.
export function settingsMenu(counts = {}, sections = SETTINGS_SECTIONS) {
  const grouped = new Set(SETTINGS_MENU.flatMap((s) => s.views));
  const extra = sections.filter((k) => !grouped.has(k));
  const item = (key) => {
    const n = counts?.[key];
    return {
      key, label: SECTION_LABELS[key] ?? key, href: `#/settings/${key}`, views: [], icon: iconFor(key, SETTINGS_ICONS),
      ...(Number.isFinite(n) && n > 0 ? { count: n } : {}),
    };
  };
  return SETTINGS_MENU.map(({ key, label, views }, i) => {
    const keys = i === SETTINGS_MENU.length - 1 ? [...views, ...extra] : views;
    return { key, label, items: keys.filter((k) => sections.includes(k)).map(item) };
  }).filter((s) => s.items.length);
}
