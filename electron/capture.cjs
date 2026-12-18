// Bildeeksport av valgte karakterer (idé 88). Rene hjelpere for IPC export-image; testes i test/capture.test.cjs.

// Heltallsrektangel innenfor bounds ({ width, height }), eller null. Avrunding kan ligge 1 px utenfor, det klippes.
function cleanRect(rect, bounds) {
  if (!rect || typeof rect !== 'object' || !bounds || !(bounds.width > 0) || !(bounds.height > 0)) return null;
  const vals = [rect.x, rect.y, rect.width, rect.height];
  if (!vals.every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
  const x = Math.round(rect.x);
  const y = Math.round(rect.y);
  let width = Math.round(rect.width);
  let height = Math.round(rect.height);
  if (x < 0 || y < 0 || width <= 0 || height <= 0) return null;
  if (x + width > bounds.width + 1 || y + height > bounds.height + 1) return null;
  width = Math.min(width, bounds.width - x);
  height = Math.min(height, bounds.height - y);
  if (width <= 0 || height <= 0) return null;
  return { x, y, width, height };
}

const pad = (n) => String(n).padStart(2, '0');

// atlas-<spill>-characters-YYYY-MM-DD.png (lokal dato), eller null for ukjent spill.
function fileName(gameId, gameIds, now) {
  if (typeof gameId !== 'string' || !Array.isArray(gameIds) || !gameIds.includes(gameId)) return null;
  const d = new Date(now);
  if (Number.isNaN(d.getTime())) return null;
  return `atlas-${gameId}-characters-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.png`;
}

module.exports = { cleanRect, fileName };
