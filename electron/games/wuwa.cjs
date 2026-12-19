// Wuthering Waves (Kuro Games). Spec: docs/specs/wuwa.md.
// Only the process name is set; every other game value (patch dates, resets, Waveplates, pity) is a
// data task and stays out of this file until someone has read it from its source (see `sources`).
// NOT SHIPPED: not in LIST in index.cjs, so no process is tracked and no play time is attributed, until the
// name below is read from Task Manager (spec: the file cannot ship with an unconfirmed process).
// Process: Client-Win64-Shipping.exe is the best known name from the spec and is NOT yet read from Task
// Manager on a PC with the game running (see `sources.processes`). It is an Unreal Engine name:
// another game with the same .exe would count as Wuthering Waves, because the tracker only compares names.
// No icon or art: Atlas draws the "WW" icon and banner from the name and accent until official art is added.
module.exports = {
  id: 'wuwa',
  name: 'Wuthering Waves',
  short: 'WuWa',
  processes: ['Client-Win64-Shipping.exe'],
  accent: '#9AD0FF',
  genre: 'gacha',
  features: ['journal', 'versions', 'goals'],
  sources: { processes: { from: 'Best known name in the spec; still to be checked in Task Manager while the game runs', read: '2026-12-19' } },
};
