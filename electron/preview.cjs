// «Atlas Preview» er en egen app med egen datamappe. Første gang den starter, kopieres
// dataene fra den offisielle Atlas, så forhåndsversjonen viser din egen spilletid.
// Etter det lever de to appene hver for seg; Preview rører aldri den offisielle filen.
const fs = require('fs');
const path = require('path');

const DATA = 'atlas-data.json';

function isPreview(version) {
  return /-preview\./.test(String(version));
}

// Kopierer stableDir/atlas-data.json til previewDir hvis Preview ikke har egne data ennå.
// Åpne økter (active) tas ikke med, ellers ville Preview avsluttet og splittet en økt
// som den offisielle appen fortsatt sporer. Returnerer true hvis noe ble kopiert.
function seedFromStable(stableDir, previewDir) {
  const from = path.join(stableDir, DATA);
  const to = path.join(previewDir, DATA);
  if (path.resolve(from) === path.resolve(to) || fs.existsSync(to) || !fs.existsSync(from)) return false;
  try {
    const data = JSON.parse(fs.readFileSync(from, 'utf8'));
    data.active = {};
    if (data.settings && typeof data.settings === 'object') {
      delete data.settings.scanner;
      delete data.settings.scannerOptIn;
    }
    fs.mkdirSync(previewDir, { recursive: true });
    fs.writeFileSync(to, JSON.stringify(data), { flag: 'wx' });
    return true;
  } catch {
    return false;
  }
}

// Prosessnavnet til den offisielle appen (productName i package.json + .exe).
const STABLE_EXE = 'atlas.exe';

// Skal denne appen la skjermskanneren hvile? Når Preview og den offisielle Atlas kjører samtidig, ville begge tatt
// bilde av skjermen og kjørt OCR mens du spiller. Da skanner bare den offisielle. names: prosessnavn (små bokstaver).
function yieldsScanner(version, names) {
  return isPreview(version) && !!names && typeof names.has === 'function' && names.has(STABLE_EXE);
}

module.exports = { isPreview, seedFromStable, yieldsScanner, STABLE_EXE };
