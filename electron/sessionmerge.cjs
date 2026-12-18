// Slår sammen økter i samme spill med kort pause mellom (f.eks. når spillet blinket ut av
// prosesslisten eller ble startet på nytt). Brukes både av tidsmålingen (nye økter) og av
// det vinduet får se (eldre data), så lagrede økter aldri endres av visningen.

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
    const prev = last[s.game];
    if (prev && s.start - prev.end <= gap) {
      prev.end = Math.max(prev.end, s.end);
      prev.parts = (prev.parts || 1) + 1;
      continue;
    }
    const copy = { ...s };
    last[s.game] = copy;
    out.push(copy);
  }
  return out;
}

module.exports = { mergeSessions, gapMs, GAP_CHOICES, DEFAULT_GAP };
