// Skanner karakterskjermen i Genshin automatisk mens spillet er åpent: tar et bilde av skjermen
// noen ganger i minuttet, leser teksten med OCR (tesseract.js, alt lokalt) og lagrer det i
// scans.json i datamappen. Den leser bare det som vises på skjermen: aldri spillets minne og
// aldri nettverkstrafikken. Bildene lagres ikke, de leses i minnet og kastes.
const fs = require('fs');
const path = require('path');
const { parseScan, applyScan, summary, readHead } = require('./scan-parse.cjs');
const img = require('./scan-image.cjs');

const INTERVAL = 2500; // så ofte skjermen sjekkes mens en karakterskjerm er åpen
const MAX_DELAY = 10_000; // uten karakterskjerm dobles ventetiden opp til dette (2,5 → 5 → 10 s)
const IDLE = 2 * 60 * 1000; // OCR-motoren lukkes etter to minutter uten bruk

// Klipp ut et område av et BGRA-bilde.
function crop(frame, r) {
  const out = Buffer.alloc(r.width * r.height * 4);
  for (let y = 0; y < r.height; y++) {
    const from = ((r.y + y) * frame.width + r.x) * 4;
    frame.bgra.copy(out, y * r.width * 4, from, from + r.width * 4);
  }
  return out;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const strip = (r) => (r ? { ...r, updated: undefined } : r);

class Scanner {
  // capture: () => Promise<[{ width, height, bgra }]> (ett bilde per skjerm),
  // encode: (bgra, w, h) => PNG, ocr: (png, psm) => Promise<string>,
  // data: navn på karakterer, våpen, sett, talents og constellations (se scan-parse.cjs),
  // enabled: () => bool (skanning på og Genshin kjører), onChange: () => void.
  constructor(dir, { capture, encode, ocr, data, enabled = () => true, onChange }) {
    this.file = path.join(dir, 'scans.json');
    Object.assign(this, { capture, encode, ocr, data, enabled, onChange });
    this.busy = false;
    this.sig = null; // hvordan panelet så ut ved forrige sjekk
    this.read = false; // om det bildet allerede er lest
    this.last = null; // siste vellykkede skanning, vises i innstillingene
    this.seen = false; // om forrige sjekk fant en karakterskjerm
    this.delay = INTERVAL; // ventetid før neste sjekk
    this.timer = null;
    this.chars = Scanner.read(this.file);
  }

  static read(file) {
    try {
      const d = JSON.parse(fs.readFileSync(file, 'utf8'));
      return d && d.chars && typeof d.chars === 'object' ? d.chars : {};
    } catch {
      return {};
    }
  }

  // Skriver chars (standard: det som er i minnet) til disk. Kaster hvis det ikke går.
  save(chars = this.chars) {
    const tmp = this.file + '.tmp';
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify({ chars }));
    fs.renameSync(tmp, this.file);
  }

  // Sjekkene kjedes med setTimeout: ventetiden øker når ingen karakterskjerm er åpen
  // (åpen verden, menyer), og går tilbake til 2,5 s så snart en karakterskjerm vises.
  start() {
    this.stop();
    this.running = true;
    this.delay = INTERVAL;
    this.schedule();
  }

  stop() {
    this.running = false;
    clearTimeout(this.timer);
    this.timer = null;
  }

  schedule() {
    this.timer = setTimeout(async () => {
      try {
        await this.tick();
      } finally {
        if (this.running) {
          this.delay = Scanner.nextDelay(this.delay, this.seen);
          this.schedule();
        }
      }
    }, this.delay);
  }

  static nextDelay(delay, seen) {
    return seen ? INTERVAL : Math.min(delay * 2, MAX_DELAY);
  }

  text(bgra, w, h, mode, psm) {
    return this.ocr(this.encode(img.binarize(bgra, w, h, mode), w, h), psm);
  }

  // Én sjekk: er en karakterskjerm åpen, og har den endret seg? Et nytt bilde leses først når
  // det har stått stille i to sjekker, så animasjoner mellom fanene ikke blir lest halvveis.
  async tick(now = Date.now()) {
    if (this.busy) return null;
    this.seen = false;
    if (!this.enabled()) return null;
    this.busy = true;
    try {
      const frames = (await this.capture()) || [];
      for (const frame of frames) {
        const { width: W, height: H, bgra } = frame;
        const hr = img.rect(W, H, img.REGIONS.head);
        const head = await this.text(crop(frame, hr), hr.width, hr.height, 'warm', '6');
        if (!readHead(head, this.data.characters)) continue;
        this.seen = true;
        const pr = img.rect(W, H, img.REGIONS.panel);
        const panel = crop(frame, pr);
        const sig = [head.trim(), ...img.signature(panel, pr.width, pr.height)];
        if (!this.sig || !img.same(sig.slice(1), this.sig.slice(1)) || sig[0] !== this.sig[0]) {
          this.sig = sig;
          this.read = false;
          return null;
        }
        if (this.read) return null;
        const passes = [
          await this.text(panel, pr.width, pr.height, 'bright', '6'),
          await this.text(panel, pr.width, pr.height, 'warm', '3'),
        ];
        const result = parseScan({ head, passes, cons: img.consUnlocked(bgra, W, H) }, this.data);
        const out = this.apply(result, now);
        // Merkes som lest først når OCR, tolking og lagring gikk bra; ellers prøves samme bilde igjen.
        this.read = true;
        return out;
      }
      this.sig = null;
      return null;
    } catch {
      return null;
    } finally {
      this.busy = false;
    }
  }

  // Lagre det som ble lest. Lagrer og varsler bare når noe faktisk er nytt. Minnet oppdateres
  // først når filen er skrevet, så minne og disk aldri sier forskjellige ting. Feiler lagringen,
  // kastes feilen videre (tick fanger den), read forblir false og bildet leses på nytt.
  apply(result, now) {
    if (!result || !result.patch) return result;
    const before = this.chars[result.char];
    const after = { ...applyScan(before, result.patch, now), enka: result.enka };
    if (!same(strip(before), strip(after))) {
      const chars = { ...this.chars, [result.char]: after };
      this.save(chars);
      this.chars = chars;
    }
    const name = this.data.characters.find((c) => c.id === result.char)?.name || '';
    this.last = { at: now, char: result.char, text: summary(result, name) };
    this.onChange?.();
    return result;
  }

  forget(id) {
    if (!this.chars[id]) return false;
    const chars = { ...this.chars };
    delete chars[id];
    this.save(chars);
    this.chars = chars;
    this.onChange?.();
    return true;
  }

  view() {
    return { count: Object.keys(this.chars).length, last: this.last };
  }
}

// Skannede karakterer i samme form som Enka-builds (electron/enka.cjs), nøklet på Enka-id.
// Det nyeste vinner: en skanning som er nyere enn Enka-dataene (enkaUpdated) går foran Enka, og
// det som mangler hentes fra Enka-builden. Er skanningen eldre og Enka har builden, vinner Enka;
// skanningen fyller da bare hull (relics i slots Enka mangler, sett når Enka ikke har relics).
function mergeBuilds(enka, scans, enkaUpdated = 0) {
  const out = { ...(enka || {}) };
  for (const s of Object.values(scans || {})) {
    if (!s || !s.enka) continue;
    if (out[s.enka] && (s.updated || 0) < enkaUpdated) {
      out[s.enka] = fillGaps(out[s.enka], s);
      continue;
    }
    const e = out[s.enka] || {};
    out[s.enka] = {
      id: s.enka,
      level: s.level ?? e.level ?? 1,
      ascension: s.ascension ?? e.ascension ?? 0,
      cons: s.cons ?? e.cons ?? 0,
      friendship: s.friendship ?? e.friendship ?? null,
      skills: e.skills || {},
      extra: e.extra || {},
      ...(s.talents ? { talents: s.talents } : {}),
      weapon: s.weapon || e.weapon || null,
      relics: mergeRelics(e.relics, s.relics),
      ...(s.sets ? { sets: s.sets } : {}),
      stats: { ...(e.stats || {}), ...(s.stats || {}) },
      scanned: s.updated || null,
    };
  }
  return out;
}

// Enka er nyere: behold Enka-builden og legg bare til det skanningen har som Enka mangler.
function fillGaps(e, s) {
  const out = { ...e };
  let used = false;
  const have = new Set((e.relics || []).map((r) => r.slot));
  const extra = (s.relics || []).filter((r) => !have.has(r.slot));
  if (extra.length) {
    out.relics = mergeRelics(extra, e.relics);
    used = true;
  }
  if (s.sets && !(e.relics || []).length) {
    out.sets = s.sets;
    used = true;
  }
  if (e.friendship == null && s.friendship != null) {
    out.friendship = s.friendship;
    used = true;
  }
  if (used) out.scanned = s.updated || null;
  return out;
}

function mergeRelics(a = [], b = []) {
  const bySlot = new Map(a.map((r) => [r.slot, r]));
  for (const r of b) bySlot.set(r.slot, r);
  const order = ['flower', 'plume', 'sands', 'goblet', 'circlet'];
  return [...bySlot.values()].sort((x, y) => order.indexOf(x.slot) - order.indexOf(y.slot));
}

// Navnelistene skanneren kjenner igjen, laget fra karakterdataene i src/data.
function namesFrom(characters, details) {
  const chars = characters.filter((c) => !c.name.includes('(') && details.characters[c.id])
    .map((c) => ({ id: c.id, name: c.name, enka: details.characters[c.id].enka || null }));
  return {
    characters: chars,
    weapons: Object.entries(details.weapons).map(([id, w]) => ({ id: +id, name: w.name, rarity: w.rarity, icon: w.icon || null })),
    sets: Object.entries(details.sets).map(([id, s]) => ({ id: +id, name: s.name })),
    names: Object.fromEntries(Object.entries(details.characters).map(([id, d]) => [id, {
      talents: d.talents.map((t) => t.name),
      cons: d.cons.map((c) => c.name),
    }])),
  };
}

// OCR med tesseract.js. Motoren startes ved første bruk og lukkes når den ikke er i bruk.
// I den ferdige appen ligger tesseract-filene utenfor app.asar (asarUnpack i package.json).
function tesseract() {
  let worker = null;
  let timer = null;
  const unpacked = (p) => p.replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);
  return async (png, psm = '3') => {
    if (!worker) {
      const { createWorker } = require('tesseract.js');
      const langPath = unpacked(path.dirname(require.resolve('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz')));
      const workerPath = unpacked(require.resolve('tesseract.js/src/worker-script/node/index.js'));
      worker = createWorker('eng', 1, { langPath, workerPath, gzip: true, cacheMethod: 'none' });
    }
    clearTimeout(timer);
    timer = setTimeout(async () => { const w = worker; worker = null; (await w)?.terminate(); }, IDLE);
    let w;
    try {
      w = await worker;
    } catch (e) {
      worker = null; // prøv å starte motoren på nytt ved neste skanning
      throw e;
    }
    await w.setParameters({ tessedit_pageseg_mode: psm });
    const { data } = await w.recognize(png);
    return data.text;
  };
}

module.exports = Scanner;
module.exports.mergeBuilds = mergeBuilds;
module.exports.namesFrom = namesFrom;
module.exports.tesseract = tesseract;
module.exports.crop = crop;
module.exports.INTERVAL = INTERVAL;
module.exports.MAX_DELAY = MAX_DELAY;
