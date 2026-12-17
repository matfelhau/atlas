// Historikk over builds: et datert øyeblikksbilde av en karakter hver gang skanningen (eller det
// som er lagt inn for hånd) endrer builden. Lagres i history.json i datamappen. Brukes til å
// sammenligne builds over tid og til når en karakter først ble sett.
const fs = require('fs');
const path = require('path');

const MAX = 50; // flest bilder per karakter; de eldste (utenom det første) kastes

// Det som teller som en endring: alt unntatt tidsstempler.
const key = (b) => JSON.stringify({ ...b, scanned: undefined, updated: undefined, manual: undefined });

class History {
  constructor(dir) {
    this.file = path.join(dir, 'history.json');
    this.data = History.read(this.file);
  }

  static read(file) {
    try {
      const d = JSON.parse(fs.readFileSync(file, 'utf8'));
      return d && d.chars && typeof d.chars === 'object' ? d : { chars: {} };
    } catch {
      return { chars: {} };
    }
  }

  // builds: { id: build } (som mergeBuilds gir). Legger til et bilde for hver karakter som er
  // endret siden forrige bilde. Gir antall nye bilder; skriver til disk bare når noe er nytt.
  record(builds, at = Date.now()) {
    const added = History.add(this.data, builds, at);
    if (added) this.save();
    return added;
  }

  // Ren variant (testes): endrer data og gir antall nye bilder.
  static add(data, builds, at) {
    let added = 0;
    for (const [id, build] of Object.entries(builds || {})) {
      if (!build) continue;
      const list = data.chars[id] || (data.chars[id] = []);
      const last = list[list.length - 1];
      if (last && key(last.build) === key(build)) continue;
      if (last && at < last.at) continue; // aldri bakover i tid
      list.push({ at, build: structuredClone(build) });
      if (list.length > MAX) list.splice(1, list.length - MAX); // behold det første (først sett)
      added++;
    }
    return added;
  }

  save() {
    const tmp = this.file + '.tmp';
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.file);
  }

  // Når hver karakter først ble sett: { id: ms }.
  firstSeen() {
    return History.firstSeen(this.data);
  }

  static firstSeen(data) {
    return Object.fromEntries(Object.entries(data.chars).filter(([, l]) => l.length).map(([id, l]) => [id, l[0].at]));
  }
}

module.exports = History;
module.exports.MAX = MAX;
