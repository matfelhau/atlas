// Reads the resin counter the game draws in the Paimon menu and the Replenish Resin pop-up
// ("Original Resin 143/200"). Text in, value out, so it is testable without the game (test/scan-hud.test.cjs).
// Only text on screen is read: never game memory or network traffic.

const MAX = 200; // Original Resin cap; a different max in the text means a misread
const LABEL = /[o0]riginal\s*r[e3]sin[^0-9]{0,12}(\d{1,3})\s*\/\s*(\d{1,3})/gi;

// Returns { resin: { value, max } | null }. The label is required: a bare "143/200" is ignored.
function parseHud(text) {
  const s = String(text ?? '');
  for (const m of s.matchAll(LABEL)) {
    const value = Number(m[1]);
    const max = Number(m[2]);
    if (max === MAX && value >= 0 && value <= max) return { resin: { value, max } };
  }
  return { resin: null };
}

module.exports = { parseHud, MAX };
