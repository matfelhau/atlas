// Skanner karakterskjermen i Genshin automatisk mens spillet er åpent: tar et bilde av skjermen
// noen ganger i minuttet, leser teksten med OCR (tesseract.js, alt lokalt) og lagrer det i
// scans.json i datamappen. Den leser bare det som vises på skjermen: aldri spillets minne og
// aldri nettverkstrafikken. Bildene lagres ikke, de leses i minnet og kastes.
const fs = require('fs');
const path = require('path');
const { parseScan, applyScan, summary, readHead, splitUnsure } = require('./scan-parse.cjs');
const img = require('./scan-image.cjs');
const hud = require('./scan-hud.cjs');
const ScanLog = require('./scanlog.cjs');
const Conf = require('./scan-confidence.cjs');
const Review = require('./review.cjs');

const INTERVAL = 2500; // så ofte skjermen sjekkes mens en karakterskjerm er åpen
const MAX_DELAY = 10_000; // uten karakterskjerm dobles ventetiden opp til dette (2,5 → 5 → 10 s)
const RESIN_REPEAT = 10 * 60 * 1000; // samme resin-verdi sendes på nytt først etter så lang tid (full resin blir stående)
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
  // enabled: () => bool (skanning på og Genshin kjører), onChange: () => void,
  // onRelic: (result) => void, kalt når en enkelt artefakt ble lest (result.patch.relic).
  // onRealm: ({ coins?, rank?, shop? }, now) => void, kalt når teapot- eller butikkskjermen ble lest (Realm currency).
  // onResin: (value, now) => void, kalt når resin er lest to sjekker på rad (uten onResin leses ikke resin).
  // onRead: (entry) => void, kalt etter hver lesing av en karakterskjerm (også feil) og for hver verdi
  // som er rettet for hånd (se electron/scanlog.cjs). probe() kaller den aldri.
  // review: () => lagret review (electron/review.cjs), for husket valg. onReview({ char, screen, at, held }) kalles når usikre
  // verdier holdes tilbake (idé 74). ocr.words (valgfritt) = ordene fra siste kall: [{ text, conf, box }].
  constructor(dir, { capture, encode, ocr, data, enabled = () => true, onChange, onRelic, onRealm, onResin, onRead, review, onReview }) {
    this.file = path.join(dir, 'scans.json');
    Object.assign(this, { capture, encode, ocr, data, enabled, onChange, onRelic, onRealm, onResin, onRead, review, onReview });
    this.crops = new Map(); // sak-id -> PNG som data-URL, bare i minnet (maks 30), aldri på disk
    this.collect = null; // ord fra OCR-passene mens panelet leses
    this.size = null; // [bredde, høyde] på bildet der en karakterskjerm sist ble sett
    this.sizeAt = null; // når
    this.realmSig = {}; // sist sette utseende per område (teapot, shop), og om det er lest
    this.hud = { pending: null, sent: null }; // resin-verdi sett én gang, og sist sendte verdi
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

  async text(bgra, w, h, mode, psm) {
    const out = await this.ocr(this.encode(img.binarize(bgra, w, h, mode), w, h), psm);
    if (this.collect && Array.isArray(this.ocr.words)) this.collect.push(...this.ocr.words);
    return out;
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
        this.size = [W, H];
        this.sizeAt = now;
        const pr = img.rect(W, H, img.REGIONS.panel);
        const panel = crop(frame, pr);
        const sig = [head.trim(), ...img.signature(panel, pr.width, pr.height)];
        if (!this.sig || !img.same(sig.slice(1), this.sig.slice(1)) || sig[0] !== this.sig[0]) {
          this.sig = sig;
          this.read = false;
          return null;
        }
        if (this.read) return null;
        const words = [];
        this.collect = words;
        let passes;
        try {
          passes = [
            await this.text(panel, pr.width, pr.height, 'bright', '6'),
            await this.text(panel, pr.width, pr.height, 'warm', '3'),
          ];
        } finally {
          this.collect = null;
        }
        const t0 = Date.now();
        const scan = { head, passes, cons: img.consUnlocked(bgra, W, H) };
        const result = parseScan(scan, this.data);
        const before = this.chars[result.char];
        const { held, emptied } = this.review || this.onReview ? this.screen(result, scan, words, before, panel, pr) : { held: [], emptied: false };
        const out = emptied ? result : this.apply(result, now);
        if (held.length) this.hold(result, held, now, [W, H]);
        if (!emptied) this.logRead(result, before, this.chars[result.char], now, Date.now() - t0, [W, H]);
        // Merkes som lest først når OCR, tolking og lagring gikk bra; ellers prøves samme bilde igjen.
        this.read = true;
        return out;
      }
      this.sig = null;
      if (this.onRealm) for (const frame of frames) await this.realm(frame, now);
      if (this.onResin) await this.readHud(frames, now);
      return null;
    } catch {
      return null;
    } finally {
      this.busy = false;
    }
  }

  // Idé 74: tar usikre verdier ut av lesingen (result.patch endres). Gir de som holdes, og om det ikke er noe igjen å lagre.
  screen(result, scan, words, before, panel, pr) {
    if (!result.patch) return { held: [], emptied: false };
    const alts = {};
    for (const p of scan.passes) {
      const one = parseScan({ ...scan, passes: [p] }, this.data);
      if (one.patch && one.char === result.char) for (const [f, v] of Object.entries(Conf.fieldValues(one.patch))) (alts[f] = alts[f] || []).push(v);
    }
    const info = Conf.fieldInfo(result.patch, words);
    const conf = Object.fromEntries(Object.entries(info).map(([f, i]) => [f, i ? i.conf : null]));
    const split = splitUnsure(result.patch, conf, before, {
      alts,
      choice: (field, raw) => Review.choiceFor(this.review ? this.review() : null, result.char, field, raw),
    });
    result.patch = split.patch;
    for (const h of split.held) h.crop = this.cropOf(panel, pr, info[h.field]?.box);
    const left = split.patch;
    const emptied = split.held.length > 0 && !(left.level != null || left.cons != null || left.talents || left.relic || left.sets || left.friendship != null || left.weapon?.level != null || (left.stats && Object.keys(left.stats).length));
    return { held: split.held, emptied };
  }

  // Utsnitt av verdien som PNG (data-URL), bare til minnet. null uten boks eller når koding feiler.
  cropOf(panel, pr, box) {
    try {
      if (!box) return null;
      const x = Math.max(0, Math.floor(box.x - 4));
      const y = Math.max(0, Math.floor(box.y - 4));
      const width = Math.min(pr.width - x, Math.ceil(box.width + 8));
      const height = Math.min(pr.height - y, Math.ceil(box.height + 8));
      if (width < 1 || height < 1) return null;
      const png = this.encode(crop({ width: pr.width, bgra: panel }, { x, y, width, height }), width, height);
      return Buffer.isBuffer(png) ? `data:image/png;base64,${png.toString('base64')}` : null;
    } catch {
      return null;
    }
  }

  // Lagrer de holdte verdiene i review (via onReview), husker utsnittene (maks 30) og logger en unsure-rad per karakter.
  hold(result, held, now, size) {
    for (const h of held) {
      const id = Review.idOf(result.char, h.field);
      this.crops.delete(id);
      if (h.crop) this.crops.set(id, h.crop);
      while (this.crops.size > 30) this.crops.delete(this.crops.keys().next().value);
    }
    this.onReview?.({ char: result.char, screen: result.screen || null, at: now, held: held.map(({ crop, ...rest }) => ({ ...rest, char: result.char, screen: result.screen || null })) });
    this.onRead?.({ at: now, char: result.char, screen: result.screen || null, status: 'unsure', changed: 0, fields: held.map((h) => h.field).slice(0, ScanLog.MAX_FIELDS), ms: 0, size, error: '' });
  }

  // Brukeren valgte en verdi i Review: skrives inn i skanningen (ikke som manuell verdi). Logger en corrected-rad når
  // valget er ulikt det som ble lest. Kaster hvis lagringen feiler. Gir false når verdien ikke kan settes.
  resolveField(id, field, value, raw, now = Date.now()) {
    const c = this.data.characters.find((x) => x.id === id);
    if (!c || !Conf.isField(field) || !Conf.validValue(field, value)) return false;
    const before = this.chars[id];
    const patch = {};
    if (field === 'level') Object.assign(patch, { level: value, ascension: ascensionFor(value, before?.ascension) });
    else if (field === 'cons' || field === 'talents') patch[field] = value;
    else if (field === 'weapon.level' || field === 'weapon.refinement') {
      if (!before?.weapon) return false;
      patch.weapon = { ...before.weapon, [field.slice(7)]: value };
    } else patch.stats = { [field.slice(5)]: value };
    const after = { ...applyScan(before, patch, now), enka: c.enka };
    const chars = { ...this.chars, [id]: after };
    this.save(chars);
    this.chars = chars;
    this.crops.delete(Review.idOf(id, field));
    if (Conf.rawOf(value) !== String(raw)) this.onRead?.({ at: now, char: id, screen: ScanLog.screenOf(field), status: 'corrected', changed: 1, fields: [field], ms: 0, size: null, error: '' });
    this.onChange?.();
    return true;
  }

  // Skriver lesingen til skannerloggen: saved når noe ble endret, unchanged når alt var likt, failed ved feil.
  logRead(result, before, after, now, ms, size) {
    if (!this.onRead || !result) return;
    const failed = !!result.error || !result.patch;
    const fields = failed ? [] : ScanLog.changedFields(before, after).map((c) => c.field);
    this.onRead({
      at: now, char: result.char || null, screen: result.screen || null,
      status: failed ? 'failed' : fields.length ? 'saved' : 'unchanged',
      changed: fields.length, fields: fields.slice(0, ScanLog.MAX_FIELDS), ms, size,
      error: failed ? result.error || 'Could not read this screen' : '',
    });
  }

  // Én lesing uten å lagre noe: ingen scans.json, ingen logg, ingen historikk og ingen endring i tick-tilstanden.
  // Gir { ok, screen, char, name, fields: [{ field, value }], error }. Venter ikke på at bildet står stille.
  async probe(now = Date.now()) {
    const none = (error) => ({ ok: false, screen: null, char: null, name: '', fields: [], error });
    if (this.busy) return none('The scanner is busy. Try again in a moment.');
    this.busy = true;
    try {
      const frames = (await this.capture()) || [];
      for (const frame of frames) {
        const { width: W, height: H, bgra } = frame;
        const hr = img.rect(W, H, img.REGIONS.head);
        const head = await this.text(crop(frame, hr), hr.width, hr.height, 'warm', '6');
        if (!readHead(head, this.data.characters)) continue;
        const pr = img.rect(W, H, img.REGIONS.panel);
        const panel = crop(frame, pr);
        const passes = [
          await this.text(panel, pr.width, pr.height, 'bright', '6'),
          await this.text(panel, pr.width, pr.height, 'warm', '3'),
        ];
        const result = parseScan({ head, passes, cons: img.consUnlocked(bgra, W, H) }, this.data);
        const name = this.data.characters.find((c) => c.id === result.char)?.name || '';
        if (result.error || !result.patch) return { ...none(result.error || 'Could not read this screen'), screen: result.screen || null, char: result.char || null, name };
        const would = ScanLog.changedFields({}, applyScan(undefined, result.patch, now));
        return { ok: true, screen: result.screen, char: result.char, name, fields: would.map((c) => ({ field: c.field, value: this.show(c.field, c.to) })), error: '' };
      }
      return none('Nothing to read. Open a character screen in Genshin.');
    } catch {
      return none('Nothing to read. Open a character screen in Genshin.');
    } finally {
      this.busy = false;
    }
  }

  // Verdien i en lesing som tekst for testresultatet.
  show(field, v) {
    if (v == null) return '';
    if (field === 'weapon.id') return this.data.weapons.find((w) => w.id === v)?.name || String(v);
    if (field === 'talents') return v.join(' / ');
    if (field === 'sets') return v.map((x) => `${x.name || this.data.sets.find((s) => s.id === x.id)?.name || x.id}${x.pieces ? ` ${x.pieces}` : ''}`).join(', ');
    if (field === 'stats') return `${Object.keys(v).length} stats`;
    if (field.startsWith('relic.')) return [v.setName, v.main ? 'main stat' : ''].filter(Boolean).join(', ') || 'artifact';
    return String(v);
  }

  // Uten karakterskjerm: er teapot eller realm-butikken åpen? Hvert område leses først når det har stått stille i to
  // sjekker, og bare én gang per bilde. Teksten må også gi tall (parseTeapot/parseShop), ellers skjer ingenting.
  async realm(frame, now) {
    const { width: W, height: H } = frame;
    for (const key of ['teapot', 'shop']) {
      const r = img.rect(W, H, img.REGIONS[key]);
      const part = crop(frame, r);
      const sig = img.signature(part, r.width, r.height);
      const prev = this.realmSig[key];
      if (!prev || !img.same(sig, prev.sig)) {
        this.realmSig[key] = { sig, read: false };
        continue;
      }
      if (prev.read) continue;
      const text = await this.text(part, r.width, r.height, 'bright', '6');
      const out = {};
      if (key === 'teapot') {
        const t = hud.parseTeapot(text);
        if (t) Object.assign(out, { coins: t.coins, rank: t.rank });
      } else {
        const items = hud.parseShop(text);
        if (items.length) out.shop = items;
      }
      prev.read = true;
      if (Object.keys(out).length) this.onRealm(out, now);
    }
  }

  // Ingen karakterskjerm: se etter resin-tallet. Samme verdi må leses to sjekker på rad før den lagres,
  // og en verdi som allerede er sendt sendes ikke igjen før det har gått ti minutter.
  async readHud(frames, now) {
    for (const frame of frames) {
      const r = img.rect(frame.width, frame.height, img.REGIONS.hud);
      const { resin } = hud.parseHud(await this.text(crop(frame, r), r.width, r.height, 'bright', '6'));
      if (!resin) continue;
      const h = this.hud;
      if (h.pending !== resin.value) { h.pending = resin.value; return; }
      if (h.sent && h.sent.value === resin.value && now - h.sent.at < RESIN_REPEAT) return;
      h.sent = { value: resin.value, at: now };
      this.onResin(resin.value, now);
      return;
    }
    this.hud.pending = null;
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
    if (result.patch.relic) this.onRelic?.(result);
    this.onChange?.();
    return result;
  }

  // Verdier lagt inn for hånd på karaktersiden (level, cons, talents slik spillet viser dem).
  // De vinner over skanneren. values: { level, cons, talents } der null fjerner
  // feltet; null for alt fjerner det manuelle helt.
  setManual(id, values, now = Date.now()) {
    const c = this.data.characters.find((x) => x.id === id);
    const manual = cleanManual(values);
    if (!c || manual === false) return false;
    // En karakter som bare er lagt inn for hånd har ingen skanntid (updated 0); bare feltene
    // som er lagt inn vises.
    const before = this.chars[id] || { relics: [], stats: {}, updated: 0 };
    const after = { ...before, enka: c.enka };
    if (manual) after.manual = { ...manual, at: now };
    else delete after.manual;
    // Rettet for hånd = en verdi som er skannet fra før og nå er endret (nye felt på en uskannet karakter er ikke en rettelse).
    const fixed = before.updated && manual ? Object.keys(manual).filter((k) => JSON.stringify(manual[k]) !== JSON.stringify(before.manual?.[k])) : [];
    const chars = { ...this.chars, [id]: after };
    if (!manual && !after.updated) delete chars[id]; // ingenting skannet: fjern hele oppføringen
    this.save(chars);
    this.chars = chars;
    for (const f of fixed) {
      this.onRead?.({ at: now, char: id, screen: ScanLog.screenOf(f), status: 'corrected', changed: 1, fields: [f], ms: 0, size: null, error: '' });
    }
    this.onChange?.();
    return true;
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

// Sjekker verdier lagt inn for hånd. Gir { level?, cons?, talents? }, null når alt er tomt,
// eller false når noe er ugyldig.
function cleanManual(values) {
  if (values == null) return null;
  if (typeof values !== 'object') return false;
  const out = {};
  const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  if (values.level != null) {
    if (!int(values.level, 1, 100)) return false;
    out.level = values.level;
  }
  if (values.cons != null) {
    if (!int(values.cons, 0, 6)) return false;
    out.cons = values.cons;
  }
  if (values.talents != null) {
    if (!Array.isArray(values.talents) || values.talents.length !== 3 || !values.talents.every((t) => int(t, 1, 15))) return false;
    out.talents = [...values.talents];
  }
  return Object.keys(out).length ? out : null;
}

// Det som er lagt inn for hånd legges øverst, uansett hvor resten kom fra.
function withManual(b, m) {
  if (!m) return b;
  return {
    ...b,
    ...(m.level != null ? { level: m.level, ascension: ascensionFor(m.level, b.ascension) } : {}),
    ...(m.cons != null ? { cons: m.cons } : {}),
    ...(m.talents ? { talents: m.talents } : {}),
    manual: m.at || true,
  };
}

// Ascension kan ikke være lavere enn nivået tillater (nivå 81–90 betyr minst ascension 6 osv.).
const ASC_CAP = [20, 40, 50, 60, 70, 80, 90];
function ascensionFor(level, current = 0) {
  const min = ASC_CAP.findIndex((cap) => level <= cap);
  const need = min < 0 ? 6 : min;
  return Math.max(need, Math.min(current || 0, 6));
}

// Skannede karakterer som builds for karaktersiden, nøklet på spillets karakter-id (feltet
// `enka` i genshin-details.json). base er builds som ligger under (bare demo-builds); skanningen
// og det som er lagt inn for hånd legges oppå, og det som mangler hentes fra base.
function mergeBuilds(base, scans) {
  const out = { ...(base || {}) };
  for (const s of Object.values(scans || {})) {
    if (!s || !s.enka) continue;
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
    out[s.enka] = withManual(out[s.enka], s.manual);
  }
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
  const fn = async (png, psm = '3') => {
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
    const { data } = await w.recognize(png, {}, { text: true, blocks: true });
    fn.words = wordsOf(data);
    return data.text;
  };
  fn.words = [];
  return fn;
}

// Ordene med sikkerhet (0-100) og boks fra et tesseract-svar: [{ text, conf, box: { x, y, width, height } }].
function wordsOf(data) {
  const list = Array.isArray(data?.words) ? data.words
    : (data?.blocks || []).flatMap((b) => b.paragraphs || []).flatMap((p) => p.lines || []).flatMap((l) => l.words || []);
  return list.filter((w) => w && typeof w.text === 'string' && Number.isFinite(w.confidence)).map((w) => ({
    text: w.text, conf: w.confidence,
    box: w.bbox ? { x: w.bbox.x0, y: w.bbox.y0, width: w.bbox.x1 - w.bbox.x0, height: w.bbox.y1 - w.bbox.y0 } : null,
  }));
}

module.exports = Scanner;
module.exports.mergeBuilds = mergeBuilds;
module.exports.cleanManual = cleanManual;
module.exports.ascensionFor = ascensionFor;
module.exports.namesFrom = namesFrom;
module.exports.tesseract = tesseract;
module.exports.wordsOf = wordsOf;
module.exports.crop = crop;
module.exports.INTERVAL = INTERVAL;
module.exports.MAX_DELAY = MAX_DELAY;
