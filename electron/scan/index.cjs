// Ett register for skannerlayouter: én fil per spill i denne mappen, og LIST gir rekkefølgen. Den første layouten er den som
// lagrer lesingene per karakter i scans.json (sink 'record'). Nytt spill = ny fil + én linje i LIST.
// En layout har id, measured, confirmed, unmeasured, regions, ocr, screens, sink, WORDS, anchor, detect, parse, summary og,
// valgfritt, pixels og idle (se electron/scan/genshin.cjs). Bare leserne i `confirmed` (og `unmeasured` for den første layouten)
// er slått på; et spill uten slike lesere blir aldri fotografert.
const fs = require('fs');
const path = require('path');

const LIST = ['genshin', 'hsr', 'zzz'];
const ALL = { genshin: () => require('./genshin.cjs'), hsr: () => require('./hsr.cjs'), zzz: () => require('./zzz.cjs') };

function layoutFor(gameId) {
  const load = Object.prototype.hasOwnProperty.call(ALL, gameId) ? ALL[gameId] : null;
  return load ? load() : null;
}

// Leserne som er slått på: de bekreftede, pluss de umålte (bare den første layouten kan ha dem).
const active = (layout) => [...(layout.confirmed || []), ...(layout.unmeasured || [])];

const isRegion = (r) => Array.isArray(r) && r.length === 4 && r.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1) && r[0] < r[2] && r[1] < r[3];

// Kaster når en layout er feil. fixtureDir (valgfri, brukes av testene): mappen med test/fixtures, der hver bekreftet leser må ha en
// oppføring med source 'screenshot' i filen layout.fixture (standard scan-<id>.json).
function validate(layout, fixtureDir = null) {
  const id = layout && layout.id;
  const fail = (msg) => { throw new Error(`scan layout ${id}: ${msg}`); };
  if (!layout || typeof id !== 'string' || !id) throw new Error('scan layout: missing id');
  if (!['record', 'emit'].includes(layout.sink)) fail('sink must be record or emit');
  const ids = new Set([...(layout.screens || []), ...(layout.idle || []).map((r) => r.id)]);
  for (const r of [...(layout.confirmed || []), ...(layout.unmeasured || [])]) if (!ids.has(r)) fail(`reader ${r} is not in screens or idle`);
  if ((layout.unmeasured || []).length && LIST[0] !== id) fail('only the first layout may list unmeasured readers');
  if ((layout.confirmed || []).length && !layout.measured) fail('confirmed readers need measured');
  const regions = layout.regions || {};
  if (!isRegion(regions.head) || !isRegion(regions.panel)) fail('regions head and panel must be four fractions');
  for (const [k, r] of Object.entries(regions)) if (!isRegion(r)) fail(`region ${k} must be four fractions with x0 < x1 and y0 < y1`);
  for (const r of layout.idle || []) if (typeof r.run !== 'function' || typeof r.handler !== 'string') fail(`idle reader ${r.id} needs handler and run`);
  if (fixtureDir && (layout.confirmed || []).length) {
    let fx = {};
    try {
      fx = JSON.parse(fs.readFileSync(path.join(fixtureDir, layout.fixture || `scan-${id}.json`), 'utf8'));
    } catch { /* ingen fil: ingen skjermbilde-oppføringer */ }
    for (const r of layout.confirmed) {
      const list = Array.isArray(fx[r]) ? fx[r] : fx[r] ? [fx[r]] : [];
      if (!list.some((e) => e && e.source === 'screenshot')) fail(`confirmed reader ${r} has no screenshot fixture`);
    }
  }
  return layout;
}

module.exports = { LIST, layoutFor, validate, active };
