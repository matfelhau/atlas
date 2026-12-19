// Faste frister per spill (idé 136): månedlige butikk- og claim-frister i spillfilen (`expiring`).
// Delt mellom electron/games/index.cjs (validering), src/lanes.js og src/today.js. Testes i test/expiring.test.cjs.
// Form: [{ id, name, kind: 'claim' | 'shop', monthly: 1..28, at: 'HH:MM UTC±N' }]. Dagen i måneden og klokkeslettet er serverens.
// Oppføringer legges til først når den ukentlige datasjekken har bekreftet dem mot spillet. De har ingen "ferdig"-tilstand.
const KINDS = ['claim', 'shop'];
const AT = /^(\d{1,2}):(\d{2}) UTC([+-]\d{1,2})$/;

const parseAt = (spec) => {
  const m = AT.exec(typeof spec === 'string' ? spec : '');
  if (!m) return null;
  const [h, min, off] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return h <= 23 && min <= 59 && off >= -12 && off <= 14 ? { h, min, off } : null;
};

// Valideringen av `expiring` i en spillfil. Kan være tom. bad(msg) kaster.
function validateConfig(list, bad) {
  if (!Array.isArray(list)) bad('expiring must be a list');
  const ids = new Set();
  for (const x of list) {
    if (!x || typeof x !== 'object' || Array.isArray(x) || typeof x.id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(x.id)) bad(`expiring id must be lowercase letters, digits and dashes: ${JSON.stringify(x?.id)}`);
    if (ids.has(x.id)) bad(`expiring ${x.id} is listed twice`);
    ids.add(x.id);
    if (typeof x.name !== 'string' || !x.name.trim()) bad(`expiring ${x.id} needs a name`);
    if (!KINDS.includes(x.kind)) bad(`expiring ${x.id}: kind must be ${KINDS.join(' or ')}`);
    if (!(Number.isInteger(x.monthly) && x.monthly >= 1 && x.monthly <= 28)) bad(`expiring ${x.id}: monthly must be a day from 1 to 28`);
    if (!parseAt(x.at)) bad(`expiring ${x.id}: at must look like "04:00 UTC+1"`);
  }
}

// Frister mellom from og until (ms, begge med): [{ id, name, kind, at }] i tidsrekkefølge. Gjentar seg hver måned.
// Klokkeslettet er serverens faste tid (uten sommertid), så resultatet er riktig uansett lokal tidssone.
function dates(game, from, until) {
  const out = [];
  if (!Array.isArray(game?.expiring) || !Number.isFinite(from) || !Number.isFinite(until) || until < from) return out;
  for (const x of game.expiring) {
    const t = parseAt(x?.at);
    if (!t || !Number.isInteger(x.monthly) || !KINDS.includes(x.kind)) continue;
    const f = new Date(from);
    // Én måned før og etter dekker serverens dag som ligger på en annen kalenderdag enn den lokale.
    for (let i = -1; ; i++) {
      const at = Date.UTC(f.getUTCFullYear(), f.getUTCMonth() + i, x.monthly, t.h - t.off, t.min);
      if (at > until) break;
      if (at >= from) out.push({ id: x.id, name: x.name, kind: x.kind, at });
    }
  }
  return out.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
}

module.exports = { KINDS, validateConfig, dates };
