// Flervalg på karakterkort (idé 88). Rene hjelpere: valget er sidetilstand og lagres aldri.
// Testes i test/multiselect.test.mjs.
import { WISH_MAX } from './endgame.js';
import { buildsByChar, rosterRows } from './roster.js';

export const EXPORT_MAX = 40;

// Legger til eller fjerner id. Gir alltid en ny liste.
export const toggle = (sel, id) => (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);

// sel pluss alle id-er mellom fromId og toId i list (begge med), i den rekkefølgen list har.
// Ukjent start (eller slutt) gir toggle av toId.
export function pickRange(sel, list, fromId, toId) {
  const a = list.indexOf(fromId);
  const b = list.indexOf(toId);
  if (a < 0 || b < 0) return toggle(sel, toId);
  const [lo, hi] = a < b ? [a, b] : [b, a];
  const out = [...sel];
  for (const id of list.slice(lo, hi + 1)) if (!out.includes(id)) out.push(id);
  return out;
}

// Er alle valgte eid / på ønskelisten? Tomt valg gir false for begge.
export function bulkState(sel, owned = [], wish = []) {
  const have = new Set(owned);
  const wished = new Set(wish);
  return { allOwned: sel.length > 0 && sel.every((id) => have.has(id)), allWished: sel.length > 0 && sel.every((id) => wished.has(id)) };
}

// Eid-knappen: alle eid gir fjerning av alle, ellers legges de som mangler til. added og removed er id-lister.
export function applyOwned(owned = [], sel = []) {
  const have = new Set(owned);
  if (sel.length && sel.every((id) => have.has(id))) {
    const out = new Set(sel);
    return { ids: owned.filter((id) => !out.has(id)), added: [], removed: [...sel] };
  }
  const added = sel.filter((id) => !have.has(id));
  return { ids: [...owned, ...added], added, removed: [] };
}

// Hva eid-knappen skriver til lagringen. Ved "marker som eid" sendes alle valgte, også de som vises som eid fra
// demo-samlingen, ellers lagres bare differansen og resten av valget forsvinner når demo-samlingen erstattes.
export function ownedWrites(owned = [], sel = []) {
  const { ids, removed } = applyOwned(owned, sel);
  return removed.length ? { value: false, ids: removed } : { value: true, ids: [...sel], added: sel.filter((id) => !owned.includes(id)), after: ids };
}

// Ønskeliste-knappen: alle på listen gir fjerning av alle. Ellers legges de som ikke er eid og ikke alt på listen til
// i valgt rekkefølge, til listen har max. skipped = valgte som er eid. full = listen ble full før alle fikk plass.
export function applyWish(wish = [], sel = [], owned = [], max = WISH_MAX) {
  const listed = new Set(wish);
  if (sel.length && sel.every((id) => listed.has(id))) {
    const out = new Set(sel);
    return { ids: wish.filter((id) => !out.has(id)), added: [], removed: [...sel], skipped: [], full: false };
  }
  const have = new Set(owned);
  const skipped = sel.filter((id) => have.has(id) && !listed.has(id));
  const ids = [...wish];
  const added = [];
  let full = false;
  for (const id of sel) {
    if (have.has(id) || listed.has(id)) continue;
    if (ids.length >= max) { full = true; break; }
    ids.push(id);
    added.push(id);
  }
  return { ids, added, removed: [], skipped, full };
}

// Ønskeliste-knappen slik vinduet bruker den. `wish` er lista vinduet viser. Når den er demo-lista (shownDemo) er
// brukerens egen liste tom, så valget legges til en tom liste: demo-figurene teller ikke mot maks, og valget lagres helt.
// picked = valgte, ikke eide figurer som havnet på lista, i valgrekkefølge (også de som vises fra før); sendes med
// til lagring så de blir stående. Eide figurer blir aldri med. Fjerning sender ingen picked.
// `real`: valgfri, lista main faktisk har lagret (uten demo-figurer) når vinduet ennå ikke har fått svar etter en redigering
// i demo. Kapasiteten regnes da på den, så vinduet aldri viser flere enn det som blir lagret (wishlistReal i wishlistSync.js).
export function wishPlan(wish = [], sel = [], owned = [], shownDemo = false, max = WISH_MAX, real = undefined) {
  const removal = applyWish(wish, sel, owned, max);
  if (removal.removed.length) return { r: removal, picked: [] };
  const r = real ? applyWish(real, sel, owned, max) : shownDemo ? applyWish([], sel, owned, max) : removal;
  const have = new Set(owned);
  const on = new Set(r.ids);
  return { r, picked: sel.filter((id) => !have.has(id) && on.has(id)) };
}

// Tekst til utklippstavlen: én linje per valgt karakter, i rekkefølgen sel har. rows er rosterRows.
export function buildsText(sel, characters, rows) {
  const name = new Map((characters || []).map((c) => [c.id, c.name]));
  const byId = new Map((rows || []).map((r) => [r.id, r]));
  return sel.map((id) => {
    const who = name.get(id) || id;
    const r = byId.get(id);
    const parts = [];
    if (r) {
      if (r.level != null) parts.push(`Lv. ${r.level}`);
      if (r.cons != null) parts.push(`C${r.cons}`);
      if (Array.isArray(r.talents) && r.talents.length) parts.push(`talents ${r.talents.join('/')}`);
      if (r.weapon) parts.push(r.refinement != null ? `${r.weapon} R${r.refinement}` : r.weapon);
    }
    return `${who}: ${parts.length ? parts.join(', ') : 'Unknown'}`;
  }).join('\n');
}

// Tekst for "Copy builds" fra rå builds (med .chars) og detaljene som bærer enka-id: bygger builds nøklet på karakter først.
export function copyBuildsText(sel, characters, builds, detailsOf) {
  const byId = buildsByChar(characters, builds, detailsOf);
  return buildsText(sel, characters, rosterRows(characters, byId, { enkaOf: (c) => c.id }));
}

const count = (v) => (Array.isArray(v) ? v.length : Number(v) || 0);

// Resultatlinjen etter en handling. kind: wish | unwish | owned | unowned | builds. r er svaret fra applyWish/applyOwned.
export function resultText(kind, r = {}) {
  if (kind === 'builds') return 'Builds copied';
  if (kind === 'unwish') return `${count(r.removed)} removed from wishlist`;
  if (kind === 'owned') return `${count(r.added)} marked as owned`;
  if (kind === 'unowned') return `${count(r.removed)} marked as not owned`;
  if (kind === 'wish') {
    const n = count(r.added);
    if (r.full) return `Wishlist is full (${WISH_MAX}). ${n} added.`;
    const m = count(r.skipped);
    return m ? `${n} added to wishlist. ${m} already owned.` : `${n} added to wishlist`;
  }
  return '';
}

// Beskjed etter bildeeksport. out er svaret fra export-image ({ saved, clipped?, reason? }). Tom tekst gir ingen beskjed (avbrutt).
export function exportText(out) {
  if (out?.saved) return out.clipped ? 'Image saved. The sheet is taller than the window, so only the visible part was captured.' : 'Image saved';
  if (out?.reason === 'offscreen') return 'Could not export: the sheet is outside the window. Enlarge the window and try again.';
  if (out?.reason === 'canceled') return '';
  return 'Could not export the image';
}

// Hvordan rutenettet starter fra lenkens siste ledd (#/game/<id>/characters/<initial>).
// 'scan-status' og 'friendship' åpner en modus, 'select' slår på valgmodus; ingen av dem er søketekst.
const START_MODES = { 'scan-status': 'scan', friendship: 'friendship' };
export function startState(initial = '') {
  const text = typeof initial === 'string' ? initial : '';
  const mode = START_MODES[text] || null;
  const selecting = text === 'select';
  return { query: mode || selecting ? '' : text, mode, selecting };
}

// Maya M29: selected cards the filters hide still count. Text for the bar: "2 selected" or "2 selected · 1 hidden by filters".
export const hiddenCount = (sel = [], visibleIds = []) => { const v = new Set(visibleIds); return sel.filter((id) => !v.has(id)).length; };
export const selectedText = (count, hidden = 0) => (hidden > 0 ? `${count} selected · ${hidden} hidden by filters` : `${count} selected`);
