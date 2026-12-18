// Tilgjengelighet (idé 89): rene hjelpere for tekststørrelse, høy kontrast og fargeblind-trygge diagrammer.
// Valgene valideres i electron/a11y.cjs. Testes i test/a11y.test.mjs.
import a11y from '../electron/a11y.cjs';

export const { TEXT_SIZES, CB_MODES } = a11y;
export const TEXT_LABELS = { small: 'Small', default: 'Default', large: 'Large', larger: 'Larger' };
export const CB_LABELS = { off: 'Off', deuteranopia: 'Deuteranopia', tritanopia: 'Tritanopia' };

export const TEXT_SCALE = { small: 0.92, default: 1, large: 1.1, larger: 1.2 };

// Alternative verdier for fargene i docs/DESIGN.md (bare grå og linjer; semantiske farger og gull beholdes).
export const HIGH_CONTRAST = { '--text': '#ffffff', '--muted': '#c9cbcf', '--dim': '#a0a3a8', '--line': '#555a62', '--select': '#c9d0ff' };

// CSS-variabler som skal settes på rot-elementet. Ukjente verdier gir standard.
export function tokenOverrides(settings = {}) {
  const scale = TEXT_SCALE[settings.textSize] ?? 1;
  return { '--ui-scale': String(scale), ...(settings.highContrast === true ? HIGH_CONTRAST : {}) };
}

// Alle variabler vi noen gang setter, slik at de kan fjernes igjen.
const ALL_TOKENS = ['--ui-scale', ...Object.keys(HIGH_CONTRAST)];
export function applyTokens(el, settings) {
  const set = tokenOverrides(settings);
  for (const k of ALL_TOKENS) { if (k in set) el.style.setProperty(k, set[k]); else el.style.removeProperty(k); }
}

// Fargepaletter (Okabe-Ito for deuteranopi; blå/gul-trygg for tritanopi).
export const PALETTES = {
  deuteranopia: ['#e69f00', '#56b4e9', '#cc79a7', '#f0e442', '#0072b2', '#d55e00'],
  tritanopia: ['#e4572e', '#17bebb', '#f2f2f2', '#9b5de5', '#7a7d84', '#ffb703'],
};

// Mønstre (lag oppå fargen). 'solid' er ingen overlegg.
export const PATTERNS = ['solid', 'stripes', 'dots', 'cross', 'rows', 'columns'];
const INK = 'rgba(0,0,0,.42)';
const PATTERN_CSS = {
  solid: null,
  stripes: [`repeating-linear-gradient(45deg, ${INK} 0 2px, transparent 2px 6px)`, null],
  dots: [`radial-gradient(${INK} 1.3px, transparent 1.7px)`, '6px 6px'],
  cross: [`repeating-linear-gradient(45deg, ${INK} 0 1.5px, transparent 1.5px 6px), repeating-linear-gradient(-45deg, ${INK} 0 1.5px, transparent 1.5px 6px)`, null],
  rows: [`repeating-linear-gradient(0deg, ${INK} 0 2px, transparent 2px 5px)`, null],
  columns: [`repeating-linear-gradient(90deg, ${INK} 0 2px, transparent 2px 5px)`, null],
};

// Style-objekt for en søyle/prikk: farge pluss mønster. Uten mønster bare farge.
export function swatchStyle(color, pattern) {
  const css = PATTERN_CSS[pattern];
  if (!css) return { background: color };
  return { backgroundColor: color, backgroundImage: css[0], ...(css[1] ? { backgroundSize: css[1] } : {}) };
}

// Bokstav per spill: første ikke-brukte bokstav/siffer i navnet, ellers et løpenummer. Alltid unik i settet.
function letters(games) {
  const used = new Set();
  return games.map((g, i) => {
    const pool = String(g.name || g.id || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const pick = [...pool].find((c) => !used.has(c)) || String((i % 9) + 1);
    let out = pick;
    for (let n = 1; used.has(out); n++) out = `${pick}${n}`;
    used.add(out);
    return out;
  });
}

// Nøkkel per spill-id: { color, pattern, letter }. Av: spillets egen farge, ingen mønster, ingen bokstav.
// Samme rekkefølge på spill gir samme tildeling, så diagrammer og forklaringer stemmer.
export function chartKey(games, mode = 'off') {
  const palette = PALETTES[mode];
  const key = {};
  if (!palette) { for (const g of games) key[g.id] = { color: g.accent, pattern: 'solid', letter: null }; return key; }
  const ls = letters(games);
  games.forEach((g, i) => { key[g.id] = { color: palette[i % palette.length], pattern: PATTERNS[i % PATTERNS.length], letter: ls[i] }; });
  return key;
}

// Kontrast (WCAG 2.x) mellom to #rrggbb-farger.
function lum(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
}
export function contrastRatio(a, b) {
  const la = lum(a), lb = lum(b);
  if (la === null || lb === null) return null;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
export const grade = (r) => (r === null ? '' : r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : r >= 3 ? 'AA large' : 'Fail');

const BASE = { '--surface': '#16191d', '--text': '#ececee', '--muted': '#8b8d91', '--dim': '#5f6266' };
// Rader til kontrastkortet for gjeldende innstilling.
export function contrastRows(settings = {}) {
  const t = { ...BASE, ...(settings.highContrast === true ? HIGH_CONTRAST : {}) };
  return [['Body text on surface', '--text'], ['Muted text', '--muted'], ['Dim labels', '--dim']].map(([label, k]) => {
    const ratio = contrastRatio(t[k], t['--surface']);
    return { label, ratio, grade: grade(ratio) };
  });
}
