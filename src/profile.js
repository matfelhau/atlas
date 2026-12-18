// Rene hjelpere for profilsiden. Validering og lagring er delt med main (electron/profile.cjs). Testes i test/profile.test.mjs.
import profile from '../electron/profile.cjs';
import { records, streak, daily, HOUR } from './time.js';

export const { NAME_MAX, FAVOURITES_MAX, uidError, cleanName, applyProfile, readProfile } = profile;

export const DEFAULT_NAME = 'Player';

// Figuren { game, id } slått opp i spillmodulene (gameModule). Null når spillet eller figuren ikke finnes.
export function findChar(ref, modules) {
  if (!ref) return null;
  const c = modules(ref.game)?.find?.(ref.id);
  return c ? { ...c, game: ref.game } : null;
}

// Er figuren valgt som favoritt?
export const isFavourite = (list, game, id) => (list || []).some((f) => f.game === game && f.id === id);

// Slår en favoritt av/på: ikke flere enn FAVOURITES_MAX, og ikke duplikater. Endrer ikke input.
export function toggleFavourite(list, game, id) {
  const cur = list || [];
  if (isFavourite(cur, game, id)) return cur.filter((f) => !(f.game === game && f.id === id));
  return cur.length >= FAVOURITES_MAX ? cur : [...cur, { game, id }];
}

// Hver eide figur på tvers av spill, for avatar- og favorittvelgeren: [{ game, id, name, icon }].
export function ownedChars(groups, owned) {
  const out = [];
  for (const { game, characters = [] } of groups) {
    const have = new Set(owned?.[game.id] || []);
    for (const c of characters) if (have.has(c.id)) out.push({ game: game.id, id: c.id, name: c.name, icon: c.icon || c.remote, rarity: c.rarity });
  }
  return out;
}

// Toppstatistikk fra økter (alle spill) og eide figurer: timer totalt, spill spilt, figurer, lengste streak, dager spilt.
export function topStats(sessions, owned) {
  const list = sessions || [];
  const total = list.reduce((n, s) => n + Math.max(0, s.end - s.start), 0);
  const games = new Set(list.map((s) => s.game));
  const characters = Object.values(owned || {}).reduce((n, ids) => n + (Array.isArray(ids) ? ids.length : 0), 0);
  return {
    hours: Math.round(total / HOUR),
    games: games.size,
    characters,
    bestStreak: streak(list).best,
    daysPlayed: daily(list).size,
  };
}

// Milepæler vi faktisk kan regne ut: neste timemilepæl, dager spilt og spill i bruk. Ingenting oppfunnet.
export function milestones(sessions) {
  const list = sessions || [];
  if (!list.length) return [];
  const r = records(list);
  return [
    { label: 'Next', value: `${r.milestone.hours}h`, note: `${Math.ceil(r.milestone.left / HOUR)}h to go` },
    { label: 'Days played', value: String(daily(list).size) },
    { label: 'Games tracked', value: String(new Set(list.map((s) => s.game)).size) },
  ];
}

// Alt siden viser, avledet av lagret profil. games: state.games; modules: gameModule.
export function profileView(p, games, modules) {
  const prof = readProfile(p);
  const avatar = findChar(prof.avatar, modules);
  const favourites = prof.favourites.map((f) => findChar(f, modules)).filter(Boolean);
  const banner = games.find((g) => g.id === prof.banner) || null;
  return { name: prof.name || DEFAULT_NAME, avatar, banner, favourites, uids: prof.uids };
}

// Utkast til lagring fra skjemaet: fyller inn UID-er per spill. Tom tekst fjerner UID-en.
export function withUid(draft, gameId, text) {
  const uids = { ...(draft.uids || {}) };
  if (String(text).trim()) uids[gameId] = text;
  else delete uids[gameId];
  return { ...draft, uids };
}
