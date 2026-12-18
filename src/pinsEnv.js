// Kobler de rene pins-hjelperne (src/pins.js) til spillmodulene og spillets sidemeny.
import { gameModule, features } from './games/index.js';
import { menuFor, resolve, pick } from './workspace.js';
import { charTab, CHAR_TABS, charHref } from './character.js';

// Navnet på en side i et spill ("Overview", "Pulls · Banners"), fra samme meny som spillsiden bruker.
export function pageLabel(game, rest) {
  const { item, view } = pick(menuFor(game, features(game)), resolve(rest, game));
  if (!item) return '';
  const v = (item.views || []).find((x) => x.key === view);
  return v ? `${item.label} · ${v.label}` : item.label;
}

const tabName = (t) => (CHAR_TABS.find(([k]) => k === charTab(t)) || [])[1] || (t === 'compare' ? 'Compare' : '');

export const pinsEnv = (games) => ({ games, mod: gameModule, pageLabel, charTab: tabName });
export { charHref };
