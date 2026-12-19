// Genshin-builds for karaktersiden: det skanneren har lest fra skjermen, med verdier lagt inn
// for hånd oppå (begge fra electron/scan/genshin.cjs og scanner.cjs). Med demo på og ingenting skannet vises
// demo-builds (aldri lagret).
const fs = require('fs');
const path = require('path');
const { mergeBuilds } = require('./scan/genshin.cjs');
const demo = require('./demo.cjs');

// s: innstillingene. scanner: Scanner-instansen, eller null hvis den ikke startet.
function builds(s, scanner, owned) {
  const scan = scanner ? scanner.view() : { count: 0, last: null };
  const chars = scanner ? scanner.chars : {};
  if (s.demo && !owned?.genshin && !scan.count) return { chars: mergeBuilds(demo.BUILDS, demo.SCANS), scan, demo: true };
  return { chars: mergeBuilds({}, chars), scan };
}

// Filene den gamle Enka-synkroniseringen lagret i datamappen. Slettes ved oppstart; feil ignoreres.
const STALE = ['enka.json', 'enka.json.tmp'];
function removeStale(dir) {
  for (const name of STALE) {
    try {
      fs.rmSync(path.join(dir, name), { force: true });
    } catch { /* ikke viktig */ }
  }
}

module.exports = { builds, removeStale, STALE };
