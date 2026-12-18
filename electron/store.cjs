// Enkel JSON-lagring med atomisk skriving og samlede (debounced) skriv.
const fs = require('fs');
const path = require('path');

const EMPTY = { version: 1, sessions: [], active: {}, owned: {}, notes: {}, wishlist: {}, goals: {}, teams: {}, targets: {}, obtained: {}, plan: {}, pulls: {}, checklist: {}, events: {}, stamina: {}, savings: {}, notified: {}, journal: {}, profile: {}, inbox: { items: [], read: [] }, pins: { version: 1, pinned: [], recents: [], favourites: [] }, visit: { last: 0, current: 0 } };

class Store {
  constructor(dir) {
    this.file = path.join(dir, 'atlas-data.json');
    this.timer = null;
    try {
      this.data = { ...EMPTY, ...JSON.parse(fs.readFileSync(this.file, 'utf8')) };
    } catch {
      this.data = structuredClone(EMPTY);
    }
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
    fs.renameSync(tmp, this.file);
  }
}

module.exports = Store;
