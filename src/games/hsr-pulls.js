// Pull-kurver for Honkai: Star Rail (se genshin-pulls.js). Karakter- og Light Cone-banner har hver sin pity-teller;
// Light Cone-banneret heter 'weapon' i pulls-configen (electron/games/hsr.cjs) og lagrede tellere bruker den nøkkelen.
export const PULLS = {
  character: { base: 0.006, softStart: 74, step: 0.06, hard: 90, featured: 0.5, guaranteeAfterLoss: true },
  weapon: { base: 0.008, softStart: 66, step: 0.07, hard: 80, featured: 0.75, guaranteeAfterLoss: true },
};
