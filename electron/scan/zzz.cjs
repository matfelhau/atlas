// Layout for Zenless Zone Zero. Hver lesing er slått av (confirmed er tom) til regionene og ordene er målt mot ekte
// skjermbilder (docs/specs/scanner-games.md, åpne spørsmål 1 og 3). Spillfilen har ennå ingen gear, ingen rangord og ingen agentliste (#62),
// så layouten er bare et grensesnitt: uten dem kjenner den ikke igjen noen skjerm. Regionene er gjetninger, ikke målinger.
// Ord og skjermer som ikke står i spillfilen (electron/games/zzz.cjs) er null til de er lest av et skjermbilde.
const Emit = require('./emit.cjs');

module.exports = {
  id: 'zzz',
  measured: null, // { size: [2560, 1440], version: '4.8', date: '2026-12-20' } når den er målt på ekte skjermbilder
  confirmed: [], // leserne som er slått på. Tom betyr at spillet aldri blir fotografert
  unmeasured: [],
  regions: {
    head: [0.06, 0, 0.3, 0.1], // gjetning
    panel: [0.6, 0.1, 0.985, 0.97], // gjetning
  },
  ocr: { head: ['warm', '6'], panel: [['bright', '6'], ['warm', '3']] },
  screens: ['attributes', 'weapon', 'piece', 'rank'], // piece = Drive Disc, weapon = W-Engine, rank = agentens duplikatrang
  sink: 'emit',
  WORDS: [], // ord på skjermen som tolkes og ikke står i spillfilen, hver med kilde i en kommentar. Ingen ennå
  // Alt her er null til det er lest av et skjermbilde (W-Engine-rangen, nivåordene og linjen med settnavnet).
  words: { level: null, pieceLevel: null, rank: null, set: null },
  anchor: Emit.anchor,
  detect: Emit.detect,
  parse: Emit.parse,
  summary: Emit.summary,
};
