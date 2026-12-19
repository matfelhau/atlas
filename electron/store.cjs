// Enkel JSON-lagring med atomisk skriving og samlede (debounced) skriv.
const fs = require('fs');
const path = require('path');
const { EMPTY, migrate } = require('./migrate.cjs');
const Backup = require('./backup.cjs');

class Store {
  constructor(dir) {
    this.file = path.join(dir, 'atlas-data.json');
    this.timer = null;
    this.recovered = null; // navnet på backupen dataene ble hentet fra, hvis filen var ødelagt
    let raw = null;
    try {
      raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch (e) {
      // Only malformed JSON is evidence of corruption. Fail closed on I/O errors
      // so a later autosave cannot replace a locked profile with stale data.
      if (e instanceof SyntaxError) {
        fs.renameSync(this.file, path.join(dir, `atlas-data.corrupt-${Date.now()}.json`));
        const b = Backup.latest(dir);
        if (b) { raw = b.data; this.recovered = b.name; }
      } else if (e.code !== 'ENOENT') {
        throw e;
      }
    }
    this.data = migrate(raw);
  }
  applyImport(patch) {
    // Exports can be partial. Migrate the combined record so defaults never
    // replace local sections omitted by the file or rejected during parsing.
    this.data = migrate({ ...this.data, ...patch });
  }
  // Skriv senere; flere endringer i samme vindu blir ett skriv til disk.
  // Et skriv som allerede er planlagt tidligere, beholdes (så timeren aldri skyves i det uendelige).
  save(delay = 1500) {
    const due = Date.now() + delay;
    if (this.timer && this.due <= due) return;
    clearTimeout(this.timer);
    this.due = due;
    this.timer = setTimeout(() => this.flush(), delay);
  }
  flush() {
    clearTimeout(this.timer);
    this.timer = null;
    const tmp = this.file + '.tmp';
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    // A file scanner can briefly lock the destination. Backup, restore and quit
    // need a synchronous result. Never queue a write that could outlive restore.
    for (let delay = 2; ; delay *= 2) {
      try {
        fs.renameSync(tmp, this.file);
        return;
      } catch (err) {
        if (delay > 8 || (err.code !== 'EPERM' && err.code !== 'EBUSY')) throw err;
        // At most three waits (2 + 4 + 8 ms), only on contention.
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delay);
      }
    }
  }
  // Glem et planlagt skriv (brukes før en gjenoppretting, så gamle data ikke skrives tilbake).
  cancel() {
    clearTimeout(this.timer);
    this.timer = null;
  }
}

Store.EMPTY = EMPTY;
module.exports = Store;
