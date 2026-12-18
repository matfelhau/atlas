// Pull-kurver for Odds-visningen (src/odds.js): per bannertype { base, softStart, step, hard, featured, guaranteeAfterLoss }.
// Nøkkelen er banner-id fra pulls-configen i electron/games/genshin.cjs. Reglene er spillets publiserte pity-regler.
export const PULLS = {
  character: { base: 0.006, softStart: 74, step: 0.06, hard: 90, featured: 0.5, guaranteeAfterLoss: true },
  weapon: { base: 0.007, softStart: 63, step: 0.07, hard: 80, featured: 0.75, guaranteeAfterLoss: true },
};
