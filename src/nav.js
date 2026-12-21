import { shortGame } from './labels.js';
import { iconFor, INSIGHTS_ICONS } from './menuIcons.js';
// Ren navigasjonslogikk for toppbaren (testes i test/nav.test.mjs).
import { matchesShortcut } from './shortcuts.js';

// "#/game/genshin/characters/Furina" -> ['game', 'genshin', 'characters', 'Furina']
export function parseRoute(hash) {
  return hash.replace(/^#\/?/, '').split('/').filter(Boolean).map((p) => {
    try { return decodeURIComponent(p); } catch { return p; }
  });
}

// Tray-panelet laster samme app på "#/tray" og viser bare den lille visningen.
export const isTrayRoute = (hash) => parseRoute(hash || '')[0] === 'tray';

// Søk: spill, karakterer (for spill med "characters"-fanen) og sider. Treff i starten av navnet først.
// groups: [{ game, characters, label }] fra characterGroups() i src/games/, ett per spill med karakterer.
// boost: { href: rang } for pins og nylig besøkt (lavere rang først innenfor samme treffkvalitet). empty: treff som vises uten søketekst.
export function search(query, games, groups = [], { year = new Date().getFullYear(), max = 8, boost = {}, empty = [] } = {}) {
  const t = query.trim().toLowerCase();
  if (!t) return empty.slice(0, max);
  const rank = (names) => {
    const ls = names.filter(Boolean).map((n) => n.toLowerCase());
    if (ls.some((n) => n.startsWith(t))) return 0;
    if (ls.some((n) => n.split(/[\s:]+/).some((w) => w.startsWith(t)))) return 1;
    return ls.some((n) => n.includes(t)) ? 2 : -1;
  };
  const hits = [];
  for (const g of games) {
    const r = rank([g.name, g.short]);
    if (r >= 0) hits.push({ r, kind: 0, label: g.name, hint: 'Game', href: `#/game/${g.id}`, icon: g.icon });
  }
  for (const { game, characters = [], label = (n) => n } of groups) {
    for (const c of characters) {
      const r = rank([c.name]);
      if (r >= 0) hits.push({ r, kind: 1, label: label(c.name), hint: `${shortGame(game)} character`, href: `#/game/${game.id}/characters/${encodeURIComponent(c.id)}`, icon: c.icon || c.remote, round: true });
    }
  }
  const pages = [['Home', '#/'], ['Insights', '#/insights'], ...INSIGHTS_VIEWS.map(([k, name]) => [`Insights: ${name}`, k === 'wrapped' ? `#/insights/wrapped/${year}` : `#/insights/${k}`]), ['Records', '#/records'], ['Keyboard shortcuts', SHORTCUTS_HREF], ['Profile', '#/profile'], ["What's new", '#/whats-new'], ['Reset lanes', '#/home/week'], ['Game shelf', '#/home/week'], ['Settings', '#/settings']];
  // Sider inne i spillene: samlingen (spill med karakterer) og pulls (gacha-spill).
  for (const { game } of groups) pages.push([`${shortGame(game)} collection`, `#/game/${game.id}/collection`]);
  for (const g of games) if ((g.features || []).includes('records')) pages.push([`${shortGame(g)} hall of fame`, `#/game/${g.id}/hall-of-fame`]);
  pages.push(['Hall of fame: all games', '#/records/hall-of-fame']);
  pages.push(['Played log', '#/records/played']);
  for (const g of games) if (g.pulls) pages.push([`${shortGame(g)} pulls`, `#/game/${g.id}/pulls`]);
  for (const [name, href] of pages) {
    const r = rank([name]);
    if (r >= 0) hits.push({ r, kind: 2, label: name, hint: 'Page', href });
  }
  return hits.sort((a, b) => a.r - b.r || (boost[a.href] ?? 9) - (boost[b.href] ?? 9) || a.kind - b.kind).slice(0, max).map(({ r, kind, ...h }) => h);
}

// Snarveisoversikten er ikke en side: søket åpner den som overlegg (TopBar sjekker denne adressen).
export const SHORTCUTS_HREF = '#shortcuts';

// Ctrl+K (Cmd+K på Mac) fokuserer søkefeltet.
export const isSearchKey = (e) => matchesShortcut('search', e);

// Rail-lenke til et sted er aktiv: "settings" for innstillinger, "profile" for profilknappen, spill-id for spillsider,
// ellers Home (også Insights og Records, som nås fra Home).
export const railActive = (route, gameIds = []) => {
  const [page, id] = route;
  if (page === 'settings' || page === 'profile') return page;
  if (page === 'game' && gameIds.includes(id)) return id;
  return 'home';
};

// Egen historikk for tilbake/frem-knappene, siden nettleseren ikke sier om det finnes noe å gå til.
// { stack: [hash...], i: posisjon }. Rene funksjoner; TopBar holder tilstanden.
const LIMIT = 100;
const norm = (hash) => (!hash || hash === '#' ? '#/' : hash);

export function history(hash) {
  return { stack: [norm(hash)], i: 0 };
}

// Ny side: kutt frem-delen og legg til. Samme side som nå endrer ingenting.
export function visit(h, hash) {
  const to = norm(hash);
  if (h.stack[h.i] === to) return h;
  const stack = [...h.stack.slice(0, h.i + 1), to].slice(-LIMIT);
  return { stack, i: stack.length - 1 };
}

// Gå d steg (-1 tilbake, 1 frem). Utenfor historikken: uendret.
export function move(h, d) {
  const i = h.i + d;
  return i < 0 || i >= h.stack.length ? h : { ...h, i };
}

export const canBack = (h) => h.i > 0;
export const canForward = (h) => h.i < h.stack.length - 1;

// Home har to faner: "#/" og "#/home" er Today, "#/home/week" er Week. Alle gamle ruter fortsetter å virke.
export const HOME_TABS = ['today', 'week'];
export function homeView(route) {
  if (route.length === 0) return { home: true, tab: 'today' };
  if (route[0] !== 'home') return { home: false, tab: 'today' };
  return { home: true, tab: route[1] === 'week' ? 'week' : 'today' };
}

// Settings har egne sider under "#/settings/<seksjon>". Andre ledd (f.eks. "games") er bare et anker på hovedsiden.
// Seksjonene i venstremenyen (idé 171). "#/settings" åpner den første (general).
export const SETTINGS_MENU = [
  { key: 'app', label: 'App', views: ['general', 'interface', 'notifications'] },
  { key: 'tracking', label: 'Tracking', views: ['tracking', 'games'] },
  { key: 'your-data', label: 'Your data', views: ['privacy', 'data'] },
];
export const SETTINGS_SECTIONS = SETTINGS_MENU.flatMap((s) => s.views);
export const settingsSection = (route) => (route[0] === 'settings' && SETTINGS_SECTIONS.includes(route[1]) ? route[1] : null);
// «#/settings/data/restore» åpner forhåndsvisningen av gjenoppretting under Restore a backup (idé 155).
export const settingsRestore = (route) => route[0] === 'settings' && route[1] === 'data' && route[2] === 'restore';
// «#/settings/data/storage» åpner Atlas storage under Data folder (idé 163).
export const settingsStorage = (route) => route[0] === 'settings' && route[1] === 'data' && route[2] === 'storage';
// «#/settings/games/resets» åpner Server and resets under Games (idé 194).
export const settingsResets = (route) => route[0] === 'settings' && route[1] === 'games' && route[2] === 'resets';
// Aktiv seksjon for en settings-rute: ukjente ledd faller tilbake til general.
export const settingsPage = (route) => (route[0] === 'settings' ? settingsSection(route) || SETTINGS_SECTIONS[0] : null);

// Startside-innstillingen -> hash å åpne ved oppstart, eller null (Home, eller et spill som er borte).
export const startRoute = (startPage, gameIds = []) => (startPage && startPage !== 'home' && gameIds.includes(startPage) ? `#/game/${startPage}` : null);

// Tverrspill-sider som nås fra Home (struktur D). Små lenker i Home-toppen.
export const HOME_LINKS = [['Insights', '#/insights'], ['Records', '#/records']];

// Insights. Rute "#/insights/<visning>[/<param>]". Ukjent visning -> første.
export const INSIGHTS_VIEWS = [['report', 'Monthly report'], ['compare', 'Compare'], ['first30', 'First 30 days'], ['timeline', 'Timeline'], ['roadmap', 'Roadmap'], ['shift', 'Attention shift'], ['wrapped', 'Wrapped'], ['resolutions', 'Resolutions'], ['pulls', 'Pulls']];
export function insightsView(route) {
  if (route[0] !== 'insights') return null;
  const known = INSIGHTS_VIEWS.some(([k]) => k === route[1]);
  return { view: known ? route[1] : INSIGHTS_VIEWS[0][0], param: known && route[2] ? route[2] : '' };
}
export const insightsHref = (view, param) => `#/insights/${view}${param ? `/${encodeURIComponent(param)}` : ''}`;

export const INSIGHTS_TABS_MAX = 6;
export const INSIGHTS_MENU = [
  { key: 'reports', label: 'Reports', views: ['report', 'wrapped', 'resolutions'] },
  { key: 'play', label: 'Play', views: ['compare', 'timeline', 'shift', 'first30'] },
  { key: 'ahead', label: 'Ahead', views: ['roadmap', 'pulls'] },
];

export function insightsLayout(views = INSIGHTS_VIEWS) {
  return views.length > INSIGHTS_TABS_MAX ? 'menu' : 'tabs';
}

export function insightsMenu(views = INSIGHTS_VIEWS) {
  const labels = new Map(views);
  const grouped = new Set(INSIGHTS_MENU.flatMap((s) => s.views));
  const extra = [...labels.keys()].filter((key) => !grouped.has(key));
  return INSIGHTS_MENU.map(({ key, label, views }) => {
    const keys = key === 'ahead' ? [...views, ...extra] : views;
    const items = keys.filter((k) => labels.has(k)).map((k) => ({
      key: k, label: labels.get(k), href: insightsHref(k), views: [], icon: iconFor(k, INSIGHTS_ICONS),
    }));
    return { key, label, items };
  }).filter((s) => s.items.length);
}

// Gamle toppnivå-ruter som har fått ny plass. Gir ny hash, eller null når ruten ikke er gammel.
// games: spillene (state.games). hasCharacters(game): har spillet en samling (standard: features inneholder "characters").
export function legacyRedirect(route, games = [], hasCharacters = (g) => (g.features || []).includes('characters')) {
  const [page, param] = route;
  const rest = param ? `/${encodeURIComponent(param)}` : '';
  if (page === 'collection') { const g = games.find(hasCharacters); return g ? `#/game/${g.id}/collection` : '#/'; }
  if (page === 'pulls') { const g = games.find((x) => x.pulls); return g ? `#/game/${g.id}/pulls/pity` : '#/'; }
  if (page === 'achievements') return '#/records';
  if (page === 'compare' || page === 'timeline' || page === 'wrapped' || page === 'report') return `#/insights/${page}${rest}`;
  return null;
}
