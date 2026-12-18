// Ren logikk for tray-panelet: plassering ved siden av systemstatusfeltet og trygg navigasjon.
// Ingen Electron-import her, så alt kan testes (test/tray-panel.test.cjs).

const GAP = 8;
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const okRect = (r) => !!r && num(r.x) && num(r.y) && num(r.width) && num(r.height);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));

// Hvilken kant oppgavelinjen sitter på, ut fra hvilken kant av arbeidsområdet ikonet ligger nærmest.
function edge(tray, work) {
  const cx = tray.x + tray.width / 2;
  const cy = tray.y + tray.height / 2;
  // Ligger ikonet utenfor arbeidsområdet, er det oppgavelinjen som tar den plassen.
  if (cy >= work.y + work.height) return 'bottom';
  if (cy <= work.y) return 'top';
  if (cx <= work.x) return 'left';
  if (cx >= work.x + work.width) return 'right';
  const d = {
    top: Math.abs(cy - work.y),
    bottom: Math.abs(cy - (work.y + work.height)),
    left: Math.abs(cx - work.x),
    right: Math.abs(cx - (work.x + work.width)),
  };
  return Object.keys(d).reduce((a, b) => (d[b] < d[a] ? b : a));
}

// Øvre venstre hjørne for panelet. Ugyldig inndata gir null (kalleren faller tilbake til midten).
// trayBounds: { x, y, width, height } (width/height kan være 0 for et punkt, f.eks. musepekeren).
function panelPosition(trayBounds, workArea, size) {
  if (!okRect(trayBounds) || !okRect(workArea) || !size || !(size.width > 0) || !(size.height > 0)) return null;
  const { width: w, height: h } = size;
  const side = edge(trayBounds, workArea);
  const cx = trayBounds.x + trayBounds.width / 2;
  const cy = trayBounds.y + trayBounds.height / 2;
  let x;
  let y;
  if (side === 'bottom') {
    x = cx - w / 2;
    y = trayBounds.y - h - GAP;
  } else if (side === 'top') {
    x = cx - w / 2;
    y = trayBounds.y + trayBounds.height + GAP;
  } else if (side === 'left') {
    x = trayBounds.x + trayBounds.width + GAP;
    y = cy - h / 2;
  } else {
    x = trayBounds.x - w - GAP;
    y = cy - h / 2;
  }
  // Hold hele panelet innenfor arbeidsområdet (er det større enn området, vinner øvre venstre kant).
  x = clamp(x, workArea.x, Math.max(workArea.x, workArea.x + workArea.width - w));
  y = clamp(y, workArea.y, Math.max(workArea.y, workArea.y + workArea.height - h));
  return { x: Math.round(x), y: Math.round(y) };
}

// Hash som hovedvinduet kan åpnes på fra panelet: bare "#/..." med vanlige tegn i stier.
function openHash(hash) {
  return typeof hash === 'string' && hash.length <= 200 && /^#\/[\w\-./%]*$/.test(hash) ? hash : '#/';
}

module.exports = { panelPosition, openHash, GAP };
