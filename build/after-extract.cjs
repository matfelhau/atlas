// electron-builder-krok: etter at Electron er pakket ut, vent til Windows (Defender) er ferdig
// med å skanne programfilen før byggeren prøver å endre den. Hindrer EBUSY-feil.
const fs = require('fs');
const path = require('path');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async function afterExtract(context) {
  if (context.electronPlatformName !== 'win32') return;
  const files = fs.readdirSync(context.appOutDir).filter((f) => f.toLowerCase().endsWith('.exe'));
  for (const f of files) {
    const file = path.join(context.appOutDir, f);
    const until = Date.now() + 90_000;
    for (;;) {
      try {
        fs.closeSync(fs.openSync(file, 'r+'));
        break;
      } catch (e) {
        if (e.code !== 'EBUSY' && e.code !== 'EPERM' || Date.now() > until) throw e;
        await sleep(1000);
      }
    }
  }
  await sleep(4000); // skanningen kan starte rett etter at filen ble ledig første gang
};
