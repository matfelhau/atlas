import { menuFor, pick, resolve } from './workspace.js';

export function barTitle(game, feats, parts) {
  if (!game) return null;
  const { item } = pick(menuFor(game, feats), resolve(parts, game));
  return item ? { icon: game.icon || '', game: game.name, page: item.label } : null;
}

export function bannerGone({ bannerBottom, barBottom, mainTop }) {
  return [bannerBottom, barBottom, mainTop].every(Number.isFinite)
    && bannerBottom <= Math.max(barBottom, mainTop);
}
