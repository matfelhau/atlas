// Tidsmåling: ett kall til tasklist hvert 20. sekund. Ingen live-oppdatering til vinduet,
// bare et varsel når en økt starter eller slutter.
const { execFile } = require('child_process');

const INTERVAL = 20_000;
const MIN_SESSION = 60_000; // kortere økter (oppstart/krasj) lagres ikke
// Spillet må ha vært borte fra prosesslisten så lenge før økten avsluttes. Ett bom i tasklist
// (treg maskin, spillet som bytter prosess, alt-tab ut av fullskjerm) skal ikke dele opp en økt.
const GRACE = 2 * 60_000;

function running() {
  return new Promise((resolve) => {
    execFile('tasklist', ['/fo', 'csv', '/nh'], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, out) => {
      if (err) return resolve(null);
      const names = new Set();
      for (const line of out.split(/\r?\n/)) {
        const end = line.indexOf('"', 1);
        if (end > 1) names.add(line.slice(1, end).toLowerCase());
      }
      resolve(names);
    });
  });
}

class Tracker {
  // skip(id) -> true når spillet ikke skal måles (pause eller slått av i innstillinger)
  // gap() -> ms: starter spillet igjen innen så lang tid etter forrige økt, fortsetter den økten.
  constructor(store, games, onChange, skip = () => false, gap = () => 0) {
    this.skip = skip;
    this.gap = gap;
    this.store = store;
    this.games = games.map((g) => ({ id: g.id, exe: g.processes.map((p) => p.toLowerCase()) }));
    this.onChange = onChange;
    this.busy = false;
    this.list = running; // prosesslisten (kan byttes ut i tester)
    // Spill hvis prosess kjørte ved siste sjekk, uansett pause eller avslått måling. Brukes av
    // skjermskanneren, som skal virke selv om tidsmålingen er satt på pause.
    this.running = new Set();
    // Økter som var åpne da appen sist ble lukket/krasjet, avsluttes ved siste kjente tidspunkt.
    for (const id of Object.keys(store.data.active)) this.close(id, store.data.active[id].seen);
  }
  start() {
    this.tick();
    this.timer = setInterval(() => this.tick(), INTERVAL);
  }
  stop() {
    clearInterval(this.timer);
    const now = Date.now();
    for (const id of Object.keys(this.store.data.active)) this.close(id, now);
    this.store.flush();
  }
  close(id, end) {
    const a = this.store.data.active[id];
    if (!a) return;
    delete this.store.data.active[id];
    if (end - a.start >= MIN_SESSION) this.store.data.sessions.push({ game: id, start: a.start, end });
    this.store.save();
  }
  // Startet spillet igjen kort tid etter forrige økt? Da tas den økten opp igjen (samme start).
  resume(id, now) {
    const gap = this.gap();
    if (!(gap > 0)) return now;
    const list = this.store.data.sessions;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].game !== id) continue;
      if (list[i].end <= now && now - list[i].end <= gap) {
        const [prev] = list.splice(i, 1);
        return prev.start;
      }
      return now;
    }
    return now;
  }
  async tick() {
    if (this.busy) return;
    this.busy = true;
    try {
      const names = await this.list();
      if (!names) return;
      this.running = new Set(this.games.filter((g) => g.exe.some((e) => names.has(e))).map((g) => g.id));
      const now = Date.now();
      const active = this.store.data.active;
      let changed = false;
      for (const g of this.games) {
        const skipped = this.skip(g.id);
        const on = !skipped && this.running.has(g.id);
        if (on && !active[g.id]) {
          active[g.id] = { start: this.resume(g.id, now), seen: now };
          changed = true;
        } else if (on) {
          active[g.id].seen = now;
        } else if (active[g.id] && (skipped || now - active[g.id].seen >= GRACE)) {
          this.close(g.id, active[g.id].seen + INTERVAL / 2);
          changed = true;
        }
      }
      // "seen" lagres med lang forsinkelse – nok til å berge en økt ved krasj uten å skrive hele tiden.
      this.store.save(changed ? 1500 : 120_000);
      if (changed) this.onChange();
    } finally {
      this.busy = false;
    }
  }
}

module.exports = Tracker;
module.exports.GRACE = GRACE;
module.exports.INTERVAL = INTERVAL;
