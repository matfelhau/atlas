// Delte regler for layouter som sender det de leser videre til handleren result (sink 'emit'): navnet øverst, skjermgjenkjenning og
// tolking av tekst ut fra spillets egne data (electron/games/<id>.cjs: gear og ranks). Ingenting her er målt mot skjermbilder:
// et ord layouten ikke har (null i layout.words) gjør at leseren ikke kjenner igjen skjermen og felt som trenger ordet blir null.
// Bare tekst inn, data ut (test/scan-hsr.test.cjs).
const { similar, findName, readLevel, readStats, parsePiece, parseEquip } = require('../scan-parse.cjs');

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const linesOf = (text) => String(text ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

// Karakteren som står øverst: { id, name } fra listen data.characters, eller null.
function anchor(head, data) {
  const list = Array.isArray(data?.characters) ? data.characters : [];
  if (!list.length) return null;
  const c = findName(linesOf(head), list);
  return c ? { id: c.id, name: c.name } : null;
}

const rankRe = (game) => (game?.ranks?.word ? new RegExp(`\\b${esc(game.ranks.word)}s?\\W{0,3}(\\d{1,2})\\b`, 'i') : null);
const labelsOf = (game) => (game?.gear?.props || []).map((p) => [p.label, p.id, p.percent === false]);

// Hvilken leser teksten hører til, eller null. Rekkefølgen: del, utstyrt våpen, attributter, rang.
function detect(text, ctx) {
  const { game, words } = ctx;
  const t = String(text ?? '');
  const schema = game?.gear;
  if (schema?.slots?.length && linesOf(t).some((l) => schema.slots.some((s) => similar(l, s.label))) && parsePiece(t, schema, words || {})) return 'piece';
  if (words?.level instanceof RegExp && words?.rank instanceof RegExp && readLevel(t, words.level) && linesOf(t).some((l) => words.rank.test(l))) return 'weapon';
  if (words?.level instanceof RegExp && readLevel(t, words.level) && Object.keys(readStats(t, labelsOf(game))).length >= 4) return 'attributes';
  const re = rankRe(game);
  if (re && re.test(t)) return 'rank';
  return null;
}

// Tolker panelet for én leser til en patch (formen står i docs/specs/scanner-games.md), eller null. passes: den lyse varianten først.
function parse(screen, passes, ctx) {
  const { game, words, data } = ctx;
  const first = (fn) => {
    for (const p of passes) {
      const v = fn(p);
      if (v) return v;
    }
    return null;
  };
  if (screen === 'piece') {
    const piece = first((p) => parsePiece(p, game?.gear, words || {}));
    return piece ? { piece } : null;
  }
  if (screen === 'weapon') {
    const weapon = first((p) => parseEquip(p, data?.equipment || null, words || {}));
    return weapon ? { weapon } : null;
  }
  if (screen === 'attributes') {
    if (!(words?.level instanceof RegExp)) return null;
    const stats = {};
    let lv = null;
    for (const p of passes) {
      lv = lv || readLevel(p, words.level);
      for (const [k, v] of Object.entries(readStats(p, labelsOf(game)))) if (stats[k] == null) stats[k] = v;
    }
    if (!lv && !Object.keys(stats).length) return null;
    return { attributes: { level: lv ? lv.level : null, levelMax: lv ? lv.max : null, stats } };
  }
  if (screen === 'rank') {
    const re = rankRe(game);
    const max = game?.ranks?.max;
    if (!re || !Number.isInteger(max)) return null;
    for (const p of passes) {
      const m = re.exec(p);
      if (m && +m[1] >= 0 && +m[1] <= max) return { rank: +m[1] };
    }
    return null;
  }
  return null;
}

const WHAT = { attributes: 'Level and stats', weapon: 'Equipment', piece: 'Piece', rank: 'Rank' };

// Kort tekst til varselet etter en lesing: "Name: Piece read".
function summary(result, name) {
  if (result.error) return result.error;
  const key = Object.keys(result.patch)[0];
  return `${name}: ${WHAT[key] || key} read`;
}

module.exports = { anchor, detect, parse, summary };
