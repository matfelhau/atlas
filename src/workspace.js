// Ren logikk for spillets arbeidsflate: sidemenyen og rutene (testes i test/workspace.test.mjs).
// Menyen kommer fra en mal per sjanger (game.genre). Bare sider hvis feature spillet har, vises.

import { iconFor } from './menuIcons.js';

export const GENRES = ['gacha', 'life-sim', 'playtime'];

// Krav: et feature-navn fra features(game), eller 'pulls' (spillet har et pulls-oppsett). Uten krav: alltid med.
// href: ekstern side (ikke en del av spillets egne ruter). views: undersider som vises som understrekede faner.
const TEMPLATES = {
  gacha: [
    { key: 'play', label: 'Play', pages: [
      { key: 'overview', label: 'Overview', views: [{ key: 'now', label: 'Now' }, { key: 'week', label: 'This week' }] },
      { key: 'today', label: 'Today', needs: ['realm', 'cooldowns'] },
      { key: 'versions', label: 'Versions', views: [
        { key: 'timeline', label: 'Timeline', needs: 'versions' },
        { key: 'update', label: 'Update day', needs: 'versions' },
        { key: 'livestream', label: 'Livestream', needs: 'versions' },
        { key: 'recap', label: 'Recap', needs: 'versions' },
      ] },
      { key: 'journal', label: 'Sessions', views: [{ key: 'journal', label: 'Journal', needs: 'journal' }, { key: 'plan', label: 'Plan', needs: 'journal' }] },
      { key: 'gallery', label: 'Gallery', needs: 'gallery' },
    ] },
    { key: 'account', label: 'Account', pages: [
      { key: 'characters', label: 'Characters', needs: 'characters', views: [{ key: 'roster', label: 'Roster', needs: 'characters' }, { key: 'ranks', label: 'Duplicates', labelFrom: 'ranks', needs: 'ranks' }, { key: 'gaps', label: 'Gaps', needs: 'gaps' }, { key: 'notes', label: 'Notes', needs: 'characters' }, { key: 'most-used', label: 'Most used', needs: 'teams' }, { key: 'patch-changes', label: 'Patch changes', needs: 'patch-changes' }, { key: 'story', label: 'Story', needs: 'story' }] },
      { key: 'teams', label: 'Teams', needs: 'teams', views: [{ key: 'teams', label: 'Teams', needs: 'teams' }, { key: 'check', label: 'Stat check', labelFrom: 'teamCheck', needs: 'team-check' }] },
      { key: 'gear', label: 'Gear', needs: ['gear', 'rolls'], views: [
        { key: 'weapons', label: 'Weapons', needs: 'gear' },
        { key: 'artifacts', label: 'Artifacts', needs: 'gear' },
        { key: 'history', label: 'Upgrade history', needs: 'gear', gameId: 'genshin' },
        { key: 'rolls', label: 'Substat rolls', needs: 'rolls' },
      ] },
      { key: 'collection', label: 'Collection', needs: 'characters' },
      { key: 'codex', label: 'Codex', needs: 'codex' },
      { key: 'scanner', label: 'Scanner', needs: 'scanner', views: [{ key: 'health', label: 'Health', needs: 'scanner' }, { key: 'activity', label: 'Activity', needs: 'scanner' }, { key: 'review', label: 'Review', needs: 'scanner' }] },
    ] },
    { key: 'pulls', label: 'Pulls', pages: [
      { key: 'pulls', label: 'Pulls', views: [
        { key: 'banners', label: 'Banners', needs: 'banners' },
        { key: 'savings', label: 'Savings', needs: 'savings' },
        { key: 'pity', label: 'Pity', needs: 'pulls' },
        { key: 'reruns', label: 'Reruns', needs: 'banners' },
        { key: 'luck', label: 'Luck', needs: 'pulls' },
        { key: 'spending', label: 'Spending', needs: 'pulls' },
        { key: 'odds', label: 'Odds', needs: 'odds' },
        { key: 'pair', label: 'Banner plan', needs: 'pair' },
      ] },
    ] },
    { key: 'progress', label: 'Progress', pages: [
      { key: 'plan', label: 'Plan', views: [
        { key: 'upgrades', label: 'Upgrades', needs: 'plan' },
        { key: 'sources', label: 'By source', needs: 'plan' },
        { key: 'prep', label: 'Patch prep', needs: 'prep' },
        { key: 'goals', label: 'Goals', needs: 'goals' },
        { key: 'bag', label: 'Bag', needs: 'bag' },
        { key: 'waste', label: 'Wasted resin', needs: 'waste' },
      ] },
      { key: 'endgame', label: 'Endgame', needs: 'endgame' },
      { key: 'mode-runs', label: 'Runs', labelFrom: 'modeRuns', needs: 'mode-runs' },
      { key: 'achievements', label: 'Achievements', needs: 'achievements' },
      { key: 'exploration', label: 'Exploration', needs: 'exploration' },
      { key: 'hall-of-fame', label: 'Hall of fame', needs: 'records' },
    ] },
  ],
  'life-sim': [
    { key: 'play', label: 'Play', pages: [
      { key: 'overview', label: 'Overview', views: [{ key: 'now', label: 'Now' }, { key: 'week', label: 'This week' }] },
      { key: 'today', label: 'Today', needs: 'cooldowns' },
      { key: 'versions', label: 'Versions', views: [
        { key: 'timeline', label: 'Timeline', needs: 'versions' },
        { key: 'update', label: 'Update day', needs: 'versions' },
        { key: 'livestream', label: 'Livestream', needs: 'versions' },
        { key: 'recap', label: 'Recap', needs: 'versions' },
      ] },
      { key: 'journal', label: 'Sessions', views: [{ key: 'journal', label: 'Journal', needs: 'journal' }, { key: 'plan', label: 'Plan', needs: 'journal' }] },
      { key: 'gallery', label: 'Gallery', needs: 'gallery' },
    ] },
    { key: 'season', label: 'Season', pages: [
      { key: 'board', label: 'Season board', needs: 'season-board' },
      { key: 'plan', label: 'Plan', views: [
        { key: 'upgrades', label: 'Upgrades', needs: 'plan' },
        { key: 'prep', label: 'Patch prep', needs: 'prep' },
        { key: 'goals', label: 'Goals', needs: 'goals' },
      ] },
      { key: 'home-journal', label: 'Home journal', needs: 'homes' },
    ] },
    { key: 'collect', label: 'Collect', pages: [
      { key: 'collections', label: 'Collections', needs: 'collections' },
      { key: 'characters', label: 'Characters', needs: 'characters' },
      { key: 'collection', label: 'Collection', needs: 'characters' },
      { key: 'codex', label: 'Codex', needs: 'codex' },
    ] },
  ],
  // Spill du har lagt til selv uten spilldata (src/customGames.js): bare sider som virker for alle spill.
  playtime: [
    { key: 'play', label: 'Play', pages: [
      { key: 'overview', label: 'Overview', views: [{ key: 'now', label: 'Now' }, { key: 'week', label: 'This week' }] },
      { key: 'journal', label: 'Sessions', views: [{ key: 'journal', label: 'Journal', needs: 'journal' }, { key: 'plan', label: 'Plan', needs: 'journal' }] },
      { key: 'gallery', label: 'Gallery', needs: 'gallery' },
    ] },
  ],
};

export const templateFor = (game) => TEMPLATES[game?.genre] || TEMPLATES.gacha;

// need: ett feature-navn, 'pulls', eller en liste (siden vises når minst ett av dem finnes).
const has = (game, features, need) => !need || (Array.isArray(need) ? need.some((n) => has(game, features, n)) : need === 'pulls' ? !!game?.pulls : (features || []).includes(need));
const base = (game) => `#/game/${game.id}`;

function menuLabel(game, entry) {
  if (entry.labelFrom === 'ranks') return game.ranks?.plural ?? entry.label;
  if (entry.labelFrom === 'modeRuns') return game.modeRuns?.label ?? entry.label;
  if (entry.labelFrom === 'teamCheck') return game.teamCheck?.label ?? entry.label;
  return entry.label;
}

// Sidemenyen: [{ key, label, items: [{ key, label, href, external?, count?, views: [{ key, label, href }] }] }].
// features: features(game) fra src/games/. counts: valgfritt { <sidenøkkel>: tall } for merkene i menyen.
// Tomme seksjoner utelates. Sider med flere visninger får underfaner; med én visning vises ingen faner.
export function menuFor(game, features, counts = {}) {
  if (!game?.id) return [];
  const out = [];
  for (const s of templateFor(game)) {
    const items = [];
    for (const p of s.pages) {
      if (!has(game, features, p.needs)) continue;
      let views = [];
      if (p.views) {
        views = p.views.filter((v) => (!v.gameId || game.id === v.gameId) && has(game, features, v.needs)).map((v) => ({
          key: v.key,
          label: menuLabel(game, v),
          href: `${base(game)}/${p.key}/${v.key}`,
        }));
        if (!views.length) continue;
      }
      const item = { key: p.key, label: menuLabel(game, p), href: p.href || (p.key === 'overview' ? base(game) : `${base(game)}/${p.key}`), views: views.length > 1 ? views : [], icon: iconFor(p.key) };
      if (p.href) item.external = true;
      if (p.views) item.view = views[0].key;
      if (Number.isFinite(counts[p.key]) && counts[p.key] > 0) item.count = counts[p.key];
      items.push(item);
    }
    if (items.length) out.push({ key: s.key, label: s.label, items });
  }
  return out;
}

// Gamle faner som har fått ny plass: gammel fane -> [side, visning].
export const LEGACY = { banners: ['pulls', 'banners'], savings: ['pulls', 'savings'], prep: ['plan', 'prep'] };

// Visninger av Characters: er delen etter characters/ en av disse, er det en visning og ikke en karakter.
export const CHARACTER_VIEWS = ['roster', 'ranks', 'gaps', 'notes', 'most-used', 'patch-changes', 'story'];

// rest = delene etter spill-id: [side, visning|karakter, underfane]. Gir { page, view, item, sub, redirect }.
// redirect er den nye hashen når ruten er gammel (ellers null). Ukjent side gir page 'overview'.
// Karakterruten #/game/<id>/characters/<karakter>/<fane> har karakteren der visningen ellers står.
export function resolve(rest = [], game = null) {
  const [p = '', a = '', b = ''] = rest.map((x) => String(x ?? ''));
  const legacy = Object.prototype.hasOwnProperty.call(LEGACY, p) ? LEGACY[p] : null;
  if (legacy) {
    const [page, view] = legacy;
    return { page, view, item: '', sub: '', redirect: game ? `${base(game)}/${page}/${view}` : `#/game/${page}/${view}` };
  }
  if (!p || p === 'overview') return { page: 'overview', view: a, item: '', sub: '', redirect: null };
  if (p === 'characters') {
    const view = a.split('?')[0];
    return CHARACTER_VIEWS.includes(view) ? { page: p, view, item: '', sub: '', redirect: null } : { page: p, view: '', item: a, sub: b, redirect: null };
  }
  // Plan › Goals har en tredje del: målets id (eller 'new').
  return { page: p, view: a, item: p === 'plan' ? b : '', sub: '', redirect: null };
}

// Sjekker en løst rute mot menyen: ukjent eller skjult side -> oversikten, ukjent visning -> første visning.
export function pick(menu, route) {
  const items = menu.flatMap((s) => s.items).filter((i) => !i.external);
  const item = items.find((i) => i.key === route.page) || items.find((i) => i.key === 'overview') || items[0] || null;
  if (!item) return { item: null, view: '', section: null };
  const section = menu.find((s) => s.items.includes(item));
  const views = item.views || [];
  const view = views.some((v) => v.key === route.view) ? route.view : (item.view || '');
  return { item, view, section, known: item.key === route.page };
}
