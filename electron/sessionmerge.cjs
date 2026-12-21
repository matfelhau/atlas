// Slår sammen økter i samme spill med kort pause mellom (f.eks. når spillet blinket ut av
// prosesslisten eller ble startet på nytt). Brukes på det vinduet får se (main.cjs state()),
// så både nye og gamle økter vises samlet, mens de lagrede øktene aldri endres.

const GAP_CHOICES = [0, 5, 15, 30, 60]; // minutter; 0 = ikke slå sammen
const DEFAULT_GAP = 15;

const gapMs = (minutes) => (GAP_CHOICES.includes(minutes) ? minutes : DEFAULT_GAP) * 60_000;

// sessions: [{ game, start, end }]. Returnerer en ny liste sortert på start; originalen røres ikke.
// To økter i samme spill slås sammen når pausen mellom dem er høyst gap (ms). Overlapp telles som 0 pause.
function mergeSessions(sessions, gap) {
  const list = (sessions || []).filter((s) => s && Number.isFinite(s.start) && Number.isFinite(s.end)).slice().sort((a, b) => a.start - b.start);
  if (!(gap > 0)) return list;
  const last = {}; // spill -> siste sammenslåtte økt
  const out = [];
  for (const s of list) {
    const key = `${s.game}:${s.demo ? 'demo' : 'real'}`; // demo-økter slås aldri sammen med ekte
    const prev = last[key];
    if (prev && !s.cut && !prev.endCut && !prev.paused && s.start - prev.end <= gap) { // en bit etter et "borte"-strekk (away.cjs) slås aldri sammen med biten før, og en bit med endCut (strekket går ut økten) tar aldri imot neste økt
      // Journalen trenger også første sluttid før den erstattes av gruppens slutt.
      prev.ends = [...(prev.ends || [prev.end]), s.end];
      if (s.end >= prev.end) { if (s.endCut) prev.endCut = true; else delete prev.endCut; if (s.paused) prev.paused = true; } // paused (spill satt på pause eller slått av): neste økt slås aldri sammen med denne, så pausen telles ikke som spilletid // endCut følger den delen som slutter sist
      prev.end = Math.max(prev.end, s.end);
      prev.parts = (prev.parts || 1) + 1;
      prev.starts = [...(prev.starts || []), s.start]; // starttidene til de senere delene (journalen er knyttet til dem)
      if (prev.recs || prev.rec || s.rec) prev.recs = [...(prev.recs || [prev.rec, ...new Array(prev.parts - 2).fill(undefined)]), s.rec]; // lagret økt per del (korrigert spilletid)
      continue;
    }
    const copy = { ...s };
    last[key] = copy;
    out.push(copy);
  }
  return out;
}

module.exports = { mergeSessions, gapMs, GAP_CHOICES, DEFAULT_GAP };
