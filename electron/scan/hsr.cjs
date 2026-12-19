// Layout for Honkai: Star Rail. Hver lesing er slått av (confirmed er tom) til regionene og ordene er målt mot ekte
// skjermbilder (docs/specs/scanner-games.md, åpent spørsmål 1). Regionene er gjetninger, ikke målinger.
// Ord og skjermer som ikke står i spillfilen (electron/games/hsr.cjs) er null til de er lest av et skjermbilde.
const Emit = require('./emit.cjs');

module.exports = {
  id: 'hsr',
  measured: null, // { size: [2560, 1440], version: '4.8', date: '2026-12-20' } når den er målt på ekte skjermbilder
  confirmed: [], // leserne som er slått på. Tom betyr at spillet aldri blir fotografert
  unmeasured: [],
  regions: {
    head: [0.06, 0, 0.3, 0.1], // gjetning
    panel: [0.6, 0.1, 0.985, 0.97], // gjetning
  },
  ocr: { head: ['warm', '6'], panel: [['bright', '6'], ['warm', '3']] },
  screens: ['attributes', 'weapon', 'piece', 'rank'],
  sink: 'emit',
  WORDS: [], // ord på skjermen som tolkes og ikke står i spillfilen, hver med kilde i en kommentar. Ingen ennå
  // Alt her er null til det er lest av et skjermbilde (Light Cone-rangen, nivåordene og linjen med settnavnet).
  words: { level: null, pieceLevel: null, rank: null, set: null },
  anchor: Emit.anchor,
  detect: Emit.detect,
  parse: Emit.parse,
  summary: Emit.summary,
};
