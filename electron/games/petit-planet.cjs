// Petit Planet (HoYoverse), global lansering 4. des. 2026 kl. 09:00 UTC+8.
// Spillprosessen er PetitPlanet.exe (HoYoPlay-launcheren teller ikke). Ingen 1.1-dato er annonsert,
// så "cycle" står tomt til vi vet hvor lange patchene er; da vises ingen gjettede datoer.
// Ingen bilder i appen ennå: ikon og banner lages fra navn og farge (se ./index.cjs).
module.exports = {
  id: 'petit-planet',
  name: 'Petit Planet',
  short: 'Petit Planet',
  processes: ['PetitPlanet.exe'],
  accent: '#F7A8C4',
  genre: 'life-sim',
  features: ['journal'],
  patches: { open: '09:00 UTC+8', known: [['1.0', '2026-12-04']] },
};
