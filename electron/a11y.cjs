// Delt mellom main.cjs (settings.cjs) og rendereren (src/a11y.js): tilgjengelighetsvalg (idé 89).
const TEXT_SIZES = ['small', 'default', 'large', 'larger'];
const CB_MODES = ['off', 'deuteranopia', 'tritanopia'];

const SETTINGS = {
  defaults: { textSize: 'default', highContrast: false, colourBlind: 'off' },
  valid: {
    textSize: (v) => TEXT_SIZES.includes(v),
    highContrast: (v) => typeof v === 'boolean',
    colourBlind: (v) => CB_MODES.includes(v),
  },
};

module.exports = { TEXT_SIZES, CB_MODES, SETTINGS };
