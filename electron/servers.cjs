// Spec 194: which server each game uses, shared by main (IPC validation, rebuildGames) and the renderer.
// A game lists its servers in `servers: [{ id, name, utcOffset }]`; the first is the default and is the one
// the reset times in the game file are written for. Offsets are fixed: servers do not follow daylight saving.
const ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
const MAX = 100;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// Names that exist on every object (`constructor`) or on classes (`prototype`) are never game or server ids.
const isProtoKey = (k) => k in Object.prototype || k === 'prototype';

// { [gameId]: serverId }. Unknown server ids are valid (they read as the default server).
const validGameServers = (v) => isObj(v) && Object.keys(v).length <= MAX
  && Object.entries(v).every(([k, id]) => ID.test(k) && !isProtoKey(k) && typeof id === 'string' && ID.test(id) && !isProtoKey(id));

// True when settings written by an import change what rebuildGames() reads (the games list depends on gameServers).
const needsGamesRebuild = (keys) => Array.from(keys || []).includes('gameServers');

const SETTINGS = { defaults: { gameServers: {} }, valid: { gameServers: validGameServers } };

// Keeps only choices that name a game and one of its servers; everything else is dropped.
function cleanGameServers(value, games = []) {
  if (!validGameServers(value)) return {};
  const out = {};
  for (const g of games) {
    const id = Object.hasOwn(value, g.id) ? value[g.id] : undefined;
    if (id !== undefined && Array.isArray(g.servers) && g.servers.some((s) => s.id === id)) out[g.id] = id;
  }
  return out;
}

// The chosen server, else the first one; null for a game without servers.
function serverOf(game, gameServers) {
  const list = game && Array.isArray(game.servers) ? game.servers : [];
  if (!list.length) return null;
  const id = isObj(gameServers) && Object.hasOwn(gameServers, game.id) ? gameServers[game.id] : null;
  const s = list.find((x) => x.id === id) || list[0];
  return { id: s.id, name: s.name, utcOffset: s.utcOffset };
}

const AT = /^(\d{1,2}:\d{2}) UTC([+-]\d{1,2})$/;
// "04:00 UTC+1" -> "04:00 UTC+2" when the string has the offset `from`; anything else is returned as it is.
function shiftAt(at, fromOffset, toOffset) {
  const m = AT.exec(typeof at === 'string' ? at : '');
  if (!m || Number(m[2]) !== fromOffset) return at;
  return `${m[1]} UTC${toOffset < 0 ? '-' : '+'}${Math.abs(toOffset)}`;
}

// The game with reset times for the chosen server. Stored deadlines, patch times and check-in are not touched.
function withServer(game, gameServers) {
  const server = serverOf(game, gameServers);
  if (!server) return game;
  const from = game.servers[0].utcOffset;
  const to = server.utcOffset;
  if (from === to) return game;
  const out = { ...game };
  if (game.checklist?.reset) out.checklist = { ...game.checklist, reset: { ...game.checklist.reset, utcOffset: to } };
  for (const key of ['resets', 'expiring']) {
    if (Array.isArray(game[key])) out[key] = game[key].map((r) => ({ ...r, at: shiftAt(r.at, from, to) }));
  }
  return out;
}

module.exports = { SETTINGS, needsGamesRebuild, ID, validGameServers, cleanGameServers, serverOf, withServer, shiftAt };
