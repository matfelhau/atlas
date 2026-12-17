// Alle innstillinger på ett sted: standardverdier og validering.
// Nye innstillinger legges til her; ukjente nøkler avvises.
const DEFAULTS = {
  keepRunning: true,      // lukk vindu = fortsett i systemstatusfeltet
  paused: false,          // pause all tidsmåling
  disabledGames: [],      // spill som ikke skal måles
  demo: true,             // vis demo-data (midlertidig, til ekte data finnes)
  genshinUid: '',         // Genshin-UID for builds fra Enka ('' = av)
  scanner: true,          // les karakterskjermene i Genshin mens spillet er åpent (bare skjermen)
};

const VALID = {
  keepRunning: (v) => typeof v === 'boolean',
  paused: (v) => typeof v === 'boolean',
  demo: (v) => typeof v === 'boolean',
  scanner: (v) => typeof v === 'boolean',
  genshinUid: (v) => v === '' || (typeof v === 'string' && /^\d{9,10}$/.test(v)),
  disabledGames: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'),
};

function read(data) {
  return { ...DEFAULTS, ...(data.settings || {}) };
}

function write(data, key, value) {
  if (!VALID[key] || !VALID[key](value)) return false;
  data.settings = { ...read(data), [key]: value };
  return true;
}

module.exports = { read, write };
