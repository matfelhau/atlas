// Når Atlas sist ble åpnet, for "Since last time" på Home (idé 44). Delt mellom main.cjs og src/today.js.
// Lagret form (store.data.visit): { last, current }
//   current  når denne (eller siste) åpningen startet (ms)
//   last     åpningen før den, altså "sist du åpnet Atlas" (ms), 0 = første gang
// En ny åpning innen SAME_VISIT av forrige regnes som samme besøk, så en rask omstart ikke sletter "siden sist".
// Testes i test/visit.test.cjs.
const SAME_VISIT = 30 * 60_000;
const SKEW = 5 * 60_000;

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const ts = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);

const emptyVisit = () => ({ last: 0, current: 0 });

// Renset objekt: ugyldige tall blir 0, og last kan aldri være etter current.
function readVisit(raw) {
  if (!plain(raw)) return emptyVisit();
  const current = ts(raw.current);
  const last = ts(raw.last);
  return { last: last && last <= current ? last : 0, current };
}

// Ny verdi ved oppstart. Ren funksjon. Klokken satt tilbake (now før current) teller som et nytt besøk uten fremtidig "last".
function startVisit(raw, now = Date.now()) {
  const v = readVisit(raw);
  const at = ts(now);
  if (!at) return v;
  if (!v.current) return { last: 0, current: at };
  if (at < v.current - SKEW) return { last: Math.min(v.last, at), current: at };
  if (at - v.current < SAME_VISIT) return { last: v.last, current: Math.max(v.current, at) };
  return { last: v.current, current: at };
}

module.exports = { SAME_VISIT, emptyVisit, readVisit, startVisit };
