// Which mode and card/table view the Characters page opens in. Pure, tested in test/roster-mode.test.mjs.
export const MODES = { 'scan-status': 'scan', friendship: 'friendship' };

export const modeOf = (mod, key) => (!mod.loadDetails || (key === 'friendship' && !mod.bond) ? null : MODES[key] || null);

// A mode link the game can't show (friendship without bond) opens Cards, not the saved Table choice.
export const startView = (mod, key, saved) => (MODES[key] && !modeOf(mod, key) ? 'grid' : saved);
