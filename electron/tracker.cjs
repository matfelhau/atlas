// Tidsmåling: ett kall til tasklist hvert 20. sekund. Ingen live-oppdatering til vinduet,
// bare et varsel når en økt starter eller slutter.
const { execFile } = require('child_process');
const { addIdle, cleanStretches, IDLE_MIN } = require('./trackrules.cjs');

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

// Strekkene lagret på en åpen økt. Alt som ikke er en liste gir en tom liste.
const savedStretches = (a) => (Array.isArray(a.idle) ? a.idle : []);

class Tracker {
  // skip(id) -> true når spillet ikke skal måles (pause eller slått av i innstillinger)
  // idle() -> sekunder siden siste tastetrykk eller musebevegelse på denne PC-en (powerMonitor.getSystemIdleTime i main).
  constructor(store, games, onChange, skip = () => false, idle = () => 0) {
    this.skip = skip;
    this.idle = idle;
    this.now = () => Date.now(); // kan byttes ut i tester
    this.store = store;
    this.games = Tracker.watch(games);
    this.onChange = onChange;
    this.busy = false;
    this.list = running; // prosesslisten (kan byttes ut i tester)
    // Spill hvis prosess kjørte ved siste sjekk, uansett pause eller avslått måling. Brukes av
    // skjermskanneren, som skal virke selv om tidsmålingen er satt på pause.
    this.running = new Set();
    this.names = null; // hele prosesslisten fra siste sjekk (brukes til å se om en annen Atlas kjører)
    // Økter som var åpne da appen sist ble lukket/krasjet, avsluttes ved siste kjente tidspunkt.
    // Er tidsmålingen fortsatt på pause ved oppstart, markeres økten som pauset.
    for (const id of Object.keys(store.data.active)) this.close(id, (store.data.active[id] || {}).seen, { paused: Boolean(this.safeSkip(id)) });
  }
  safeSkip(id) {
    try { return this.skip(id); } catch { return false; }
  }
  static watch(games) {
    return games.map((g) => ({ id: g.id, exe: g.processes.map((p) => p.toLowerCase()) }));
  }
  // Bytter listen over spill (et spill er lagt til, fjernet eller har fått ny prosess). Åpne økter for spill som er borte
  // eller har ny prosess avsluttes først, ved siste gang de ble sett. Andre åpne økter røres ikke.
  setGames(games, now = Date.now()) {
    const next = Tracker.watch(games);
    for (const id of Object.keys(this.store.data.active)) {
      const n = next.find((g) => g.id === id);
      const old = this.games.find((g) => g.id === id);
      if (!n || !old || n.exe.join() !== old.exe.join()) this.close(id, Math.min(now, this.store.data.active[id].seen + INTERVAL / 2));
    }
    this.games = next;
    this.running = new Set([...this.running].filter((id) => next.some((g) => g.id === id)));
  }
  start() {
    this.tick();
    this.timer = setInterval(() => this.tick(), INTERVAL);
  }
  stop() {
    clearInterval(this.timer);
    const now = this.now();
    // Avsluttes ved siste gang spillet ble sett (ikke nå): kan ha vært borte i opptil GRACE.
    for (const [id, a] of Object.entries(this.store.data.active)) this.close(id, Math.min(now, a.seen + INTERVAL / 2));
    this.store.flush();
  }
  // { paused: true }: økten ble avsluttet fordi tidsmålingen er satt på pause eller spillet er slått av. Den lagres med
  // paused: true, og mergeSessions slår den aldri sammen med neste økt, så en pause telles ikke som spilletid.
  close(id, end, { paused = false } = {}) {
    const a = this.store.data.active[id];
    if (!a) return;
    delete this.store.data.active[id];
    if (typeof a !== 'object' || !Number.isFinite(a.start) || !Number.isFinite(end)) { this.store.save(); return; }
    if (end - a.start >= MIN_SESSION) {
      const session = { game: id, start: a.start, end };
      if (paused) session.paused = true;
      this.store.data.sessions.push(session);
      // Stille strekk (minst 5 minutter uten input) lagres sammen med økten. Et strekk som er åpent ved slutten slutter ved øktens slutt.
      const stretches = [...savedStretches(a), ...(Number.isFinite(a.idleFrom) ? [{ from: a.idleFrom, to: end }] : [])];
      if (stretches.length) this.store.data.idle = addIdle(this.store.data.idle, session, stretches);
    }
    this.store.save();
  }
  // Følger tastatur og mus mens spillet kjører: åpner et strekk ved siste input når PC-en har vært stille i IDLE_MIN,
  // og lukker det når input kommer tilbake.
  trackIdle(a, now) {
    let ms = 0;
    try { ms = Number(this.idle()) * 1000; } catch { ms = 0; }
    if (!Number.isFinite(ms) || ms < 0) ms = 0;
    if (!Array.isArray(a.idle)) a.idle = []; // lagret data kan være ødelagt
    if (a.idleFrom != null && !Number.isFinite(a.idleFrom)) delete a.idleFrom;
    if (ms >= IDLE_MIN) {
      if (a.idleFrom == null) a.idleFrom = Math.max(a.start, now - ms);
    } else if (a.idleFrom != null) {
      const stretch = { from: a.idleFrom, to: Math.max(a.idleFrom, now - ms) };
      a.idle = [...a.idle, ...cleanStretches({ start: stretch.from, end: stretch.to }, [stretch])];
      delete a.idleFrom;
    }
  }
  // Pausen lagres uavhengig av prosesslisten og av en lesing som pågår: en åpen økt for et pauset spill avsluttes ved
  // pausetidspunktet (nå), også når tasklist er treg eller feiler.
  applyPause() {
    const pauseAt = this.now();
    let pausedNow = false;
    for (const id of Object.keys(this.store.data.active)) {
      if (this.safeSkip(id)) { this.close(id, pauseAt, { paused: true }); pausedNow = true; }
    }
    if (pausedNow) { this.store.save(1500); this.onChange(); }
  }
  async tick() {
    this.applyPause(); // før busy-sjekken, så en pause aldri venter på en pågående lesing
    if (this.busy) return;
    this.busy = true;
    try {
      const names = await this.list();
      if (!names) return;
      this.names = names;
      this.running = new Set(this.games.filter((g) => g.exe.some((e) => names.has(e))).map((g) => g.id));
      const now = this.now();
      const active = this.store.data.active;
      let changed = false;
      for (const g of this.games) {
        const skipped = this.skip(g.id);
        const on = !skipped && this.running.has(g.id);
        if (on && !active[g.id]) {
          active[g.id] = { start: now, seen: now };
          this.trackIdle(active[g.id], now);
          changed = true;
        } else if (on) {
          active[g.id].seen = now;
          this.trackIdle(active[g.id], now);
        } else if (active[g.id] && (skipped || now - active[g.id].seen >= GRACE)) {
          this.close(g.id, Math.min(now, active[g.id].seen + INTERVAL / 2), { paused: skipped });
          changed = true;
        }
      }
      // "seen" lagres med lang forsinkelse – nok til å berge en økt ved krasj uten å skrive hele tiden.
      this.store.save(changed ? 1500 : 120_000);
      if (changed) this.onChange();
      if (this.onTick) this.onTick(this.running); // Daily round (idé 147)
    } finally {
      this.busy = false;
    }
  }
}

module.exports = Tracker;
module.exports.GRACE = GRACE;
module.exports.INTERVAL = INTERVAL;
