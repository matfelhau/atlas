// Gjør en datafil fra en hvilken som helst eldre Atlas-versjon om til dagens form.
// Regler: ingenting brukeren har lagt inn kastes hvis det har riktig type; nøkler som mangler
// får tomme standardverdier; en toppnøkkel med feil type (f.eks. sessions som ikke er en liste)
// erstattes av standardverdien, så resten av appen aldri krasjer på gamle eller rare filer.
// Ukjente toppnøkler beholdes (de kan komme fra en nyere versjon).
// Gamle datafiler i test/fixtures/data/ kjøres gjennom dette i hver PR (test/migrate.test.cjs).
const VERSION = 1;

// One key per line, in alphabetical order (after version), so PRs that add different keys
// don't touch the same line and don't conflict.
const EMPTY = {
  version: VERSION,
  active: {},
  away: {},
  bag: {},
  breaks: { rest: [], trips: [] },
  charNotes: {},
  checkin: {},
  checklist: {},
  cooldowns: {},
  customGames: [],
  customGamesRemoved: [],
  dailyRead: {},
  dex: {},
  doubleDrops: {},
  endgameLog: {},
  eventLog: {},
  events: {},
  gallery: {},
  gear: {},
  goals: {},
  homeJournal: {},
  idle: {},
  inbox: { items: [], read: [] },
  journal: {},
  livestream: {},
  loadouts: {},
  modeRuns: {},
  notes: {},
  notified: {},
  obtained: {},
  owned: {},
  passes: {},
  pins: { version: 1, pinned: [], recents: [], favourites: [] },
  plan: {},
  played: {},
  profile: {},
  progress: {},
  pulls: {},
  ranks: {},
  realm: {},
  resinLog: {},
  resolutions: {},
  review: { items: [], choices: {} },
  savings: {},
  scanlog: { entries: [] },
  scanned: {},
  seasonBoard: {},
  seasons: {},
  sessionPlan: {},
  sessions: [],
  shelf: {},
  spending: {},
  stamina: {},
  story: {},
  targets: {},
  teams: {},
  teamNeeds: {},
  updateDay: {},
  valuehist: {},
  versionNotes: {},
  visit: { last: 0, current: 0 },
  walletLog: {},
  weeklyBosses: {},
  weeklyCaps: {},
  welcome: {},
  wishlist: {},
};

const kind = (v) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v);
const isObj = (v) => kind(v) === 'object';

// En økt er brukbar hvis den har et spill og start/slutt som tall. Andre rader hoppes over.
const validSession = (s) => isObj(s) && typeof s.game === 'string' && Number.isFinite(s.start) && Number.isFinite(s.end);

function migrate(raw) {
  const data = structuredClone(EMPTY);
  if (!isObj(raw)) return data;
  for (const [k, v] of Object.entries(raw)) {
    if (k === 'version') continue;
    if (k in EMPTY && kind(v) !== kind(EMPTY[k])) continue; // feil type: behold standardverdien
    data[k] = v;
  }
  // Every scanner log entry written before the log named a game was a Genshin read.
  if (Array.isArray(data.scanlog.entries)) data.scanlog = { ...data.scanlog, entries: data.scanlog.entries.map((e) => (isObj(e) && e.game == null ? { ...e, game: 'genshin' } : e)) };
  data.sessions = data.sessions.filter(validSession);
  if (data.settings?.scanner === true && data.settings.scannerOptIn !== true) {
    data.settings = { ...data.settings, scanner: false };
  }
  data.version = VERSION;
  return data;
}

module.exports = { VERSION, EMPTY, migrate, validSession };
