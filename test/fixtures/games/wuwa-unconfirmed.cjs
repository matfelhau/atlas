// SYNTHETIC TEST FIXTURE, never shipped (not under electron/). It holds the values docs/specs/wuwa.md calls
// unconfirmed, so tests can still check `sources` validation and the genre/features of the planned game.
// Do not copy these values into electron/games/wuwa.cjs until they are read from the source.
module.exports = {
  id: 'wuwa',
  name: 'Wuthering Waves',
  short: 'WuWa',
  processes: ['Client-Win64-Shipping.exe'],
  accent: '#9AD0FF',
  genre: 'gacha',
  features: ['journal', 'versions', 'goals'],
  sources: { processes: { from: 'Synthetic fixture value, not read from a source', read: '2026-12-19' } },
};
