// Alle innstillinger på ett sted: standardverdier og validering.
// Nye innstillinger legges til her; ukjente nøkler avvises.
const { SETTINGS: NOTIFY, migrate } = require('./notify.cjs');
const { SETTINGS: OVERVIEW } = require('./overview.cjs');
const { SETTINGS: SIDEMENU } = require('./sidemenu.cjs');
const { SETTINGS: LAYOUT } = require('./layout.cjs');
const { SETTINGS: ROUND } = require('./round.cjs');
const { SETTINGS: PRIVACY } = require('./privacy.cjs');
const { SETTINGS: A11Y } = require('./a11y.cjs');
const { SETTINGS: GALLERY } = require('./gallery.cjs');
const { SETTINGS: SERVERS } = require('./servers.cjs');
const { SETTINGS: STARTUP, LOGIN_KEY } = require('./startup.cjs');
const { GAP_CHOICES, DEFAULT_GAP } = require('./sessionmerge.cjs');
const { SETTINGS: TRACKRULES } = require('./trackrules.cjs');

// Data freshness (spec 195): days before a number shows as Getting old.
const FRESH_CHOICES = [1, 3, 7, 14];

const DEFAULTS = {
  ...GALLERY.defaults,
  ...TRACKRULES.defaults, // sporingsregler: minste økt og stille-timeout (idé 206)
  keepRunning: true,      // lukk vindu = fortsett i systemstatusfeltet
  paused: false,          // pause all tidsmåling
  disabledGames: [],      // spill som ikke skal måles
  demo: true,             // vis demo-data (midlertidig, til ekte data finnes)
  errorsSeenAt: 0,        // ms: feil i loggen nyere enn dette er «nye» i footeren (idé 169)
  scanner: false,         // screen reading requires an explicit local choice
  density: 'comfortable', // 'comfortable' | 'compact': klasse på app-roten
  startPage: 'home',      // 'home' eller et spill-id: siden Atlas åpner på
  currency: 'NOK',        // valuta for Spending-sidene (bare visning, ingenting regnes om)
  mergeGap: DEFAULT_GAP,  // minutter: økter i samme spill med kortere pause enn dette blir én økt (0 = av)
  freshDays: 3,           // Data freshness: dager før et tall vises som Getting old på Home
  dayRollover: 4,         // timen (0-23) da "i dag" starter; lagres nå, brukes av dagsvelgere etter hvert
  busyDay: '',            // Busy day: '' (av) eller lokal dag 'YYYY-MM-DD' bryteren ble slått på; er av igjen neste dag
  whatsNewSeen: '',       // What's new: siste endringslogg brukeren har åpnet ("versjon:antall"), styrer prikken i footeren
  ...OVERVIEW.defaults,   // spilloversikt: Compact/Rich og siste side per spill
  ...SIDEMENU.defaults,   // sidemeny: lukkede seksjoner per spill
  ...LAYOUT.defaults,     // Home: rekkefølge, størrelse og skjulte widgets per fane
  ...ROUND.defaults,      // Daily round: rekkefølge og spillfiler (idé 147)
  ...PRIVACY.defaults,    // personvern: hvem som kan se status, spilletid, figurer og UID (nobody som standard; ingenting sendes)
  ...A11Y.defaults,       // tilgjengelighet: tekststørrelse, høy kontrast, fargeblind-trygge diagrammer
  ...SERVERS.defaults,    // servere: { spill: server-id } for nullstillingstider (idé 194)
  ...STARTUP.defaults,    // oppstart: start minimert i systemstatusfeltet
  ...NOTIFY.defaults,     // varsler: Windows-hovedbryter, Bell/Windows per type, gruppering, dempede spill, hold, stille timer
};

const DENSITIES = ['comfortable', 'compact'];
const CURRENCIES = ['NOK', 'SEK', 'DKK', 'EUR', 'USD', 'GBP'];

const VALID = {
  ...GALLERY.valid,
  ...TRACKRULES.valid,
  density: (v) => DENSITIES.includes(v),
  startPage: (v) => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,40}$/.test(v),
  currency: (v) => CURRENCIES.includes(v),
  mergeGap: (v) => GAP_CHOICES.includes(v),
  freshDays: (v) => FRESH_CHOICES.includes(v),
  dayRollover: (v) => Number.isInteger(v) && v >= 0 && v <= 23,
  keepRunning: (v) => typeof v === 'boolean',
  paused: (v) => typeof v === 'boolean',
  demo: (v) => typeof v === 'boolean',
  busyDay: (v) => v === '' || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)),
  whatsNewSeen: (v) => typeof v === 'string' && v.length <= 40,
  errorsSeenAt: (v) => Number.isFinite(v) && v >= 0,
  scanner: (v) => typeof v === 'boolean',
  ...OVERVIEW.valid,
  ...SIDEMENU.valid,
  ...LAYOUT.valid,
  ...ROUND.valid,
  ...PRIVACY.valid,
  ...A11Y.valid,
  ...SERVERS.valid,
  ...STARTUP.valid,
  [LOGIN_KEY]: (v) => typeof v === 'boolean', // gyldig å sende, men lagres av operativsystemet (main), ikke her
  ...NOTIFY.valid,
  disabledGames: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'),
};

// Bare kjente nøkler: gamle innstillinger som ikke finnes lenger (f.eks. genshinUid) hoppes over.
function read(data) {
  const saved = migrate(data.settings || {}); // gamle varselnøkler får samme betydning i nye
  const values = Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, Object.hasOwn(saved, k) && (!VALID[k] || VALID[k](saved[k])) ? saved[k] : v]));
  // Older versions saved scanner:true even when only an unrelated setting changed.
  values.scanner = values.scanner && saved.scannerOptIn === true;
  return values;
}

// Delt av main (IPC) og renderer: er dette en gyldig verdi for nøkkelen? Ukjente nøkler er aldri gyldige.
const valid = (key, value) => Object.hasOwn(VALID, key) && VALID[key](value);

function write(data, key, value) {
  if (!valid(key, value) || !Object.hasOwn(DEFAULTS, key)) return false;
  data.settings = { ...read(data), [key]: value };
  if (data.settings.scanner) data.settings.scannerOptIn = true;
  return true;
}

module.exports = { read, write, valid, DEFAULTS, DENSITIES, CURRENCIES, GAP_CHOICES, FRESH_CHOICES };
