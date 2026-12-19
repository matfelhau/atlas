// Wuthering Waves (Kuro Games). Spec: docs/specs/wuwa.md.
// NOT SHIPPED and NOT COMPLETE: not in LIST in index.cjs, so nothing is tracked or attributed.
// The `processes` block (and its `sources.processes`) is left out on purpose: the .exe name is not yet read
// from Task Manager on a PC with the game running (spec "Hard rule": unconfirmed values are not typed into
// the file). validate() rejects this file until `processes` is added with a real `sources.processes` read.
// Every other game value (patch dates, resets, Waveplates, pity) is a data task and stays out until read.
// No icon or art: Atlas draws the "WW" icon and banner from the name and accent until official art is added.
module.exports = {
  id: 'wuwa',
  name: 'Wuthering Waves',
  short: 'WuWa',
  accent: '#9AD0FF',
  genre: 'gacha',
  features: ['journal', 'versions', 'goals'],
};
