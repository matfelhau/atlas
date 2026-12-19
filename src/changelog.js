// What's new (idé 86): ren logikk for endringsloggen (data i src/changelogData.js). Testes i test/changelog.test.mjs.
import { CHANGELOG } from './changelogData.js';

export const AREAS = ['Home', 'Games', 'Characters', 'Planning', 'Stats and records', 'Scanner', 'Notifications', 'Settings and data', 'Look and feel'];
export const TYPES = [['new', 'New'], ['improved', 'Improved'], ['fixed', 'Fixed']];
export const HREF = '#/whats-new';
// Når en versjon er full, starter neste versjon (bump patch i package.json), så loggen får struktur.
export const MAX_ITEMS = 40;

// "0.1.3-preview.186" -> "0.1.3". Tom eller rar tekst -> ''.
export const baseVersion = (v) => (/^\d+\.\d+\.\d+/.exec(String(v ?? '').trim()) || [''])[0];
export const isPreviewVersion = (v) => /-preview\b/i.test(String(v ?? ''));

// Versjonen som skal åpnes: den i adressen hvis den finnes, ellers appens egen, ellers den nyeste.
export function pickVersion(log, wanted, appVersion) {
  for (const v of [wanted, baseVersion(appVersion)]) {
    const hit = v && log.find((e) => e.version === v);
    if (hit) return hit;
  }
  return log[0] || null;
}

export function counts(items) {
  const out = { all: items.length, new: 0, improved: 0, fixed: 0 };
  for (const it of items) if (it.type in out) out[it.type]++;
  return out;
}

// Punktene gruppert per område i fast rekkefølge, nye først innen hvert område. filter: 'all' | type.
export function groupByArea(items, filter = 'all') {
  const order = Object.fromEntries(TYPES.map(([t], i) => [t, i]));
  const shown = filter === 'all' ? items : items.filter((it) => it.type === filter);
  return AREAS.map((area) => ({
    area,
    items: shown.map((it, i) => ({ ...it, i })).filter((it) => it.area === area)
      .sort((a, b) => order[a.type] - order[b.type] || a.i - b.i).map(({ i, ...it }) => it),
  })).filter((g) => g.items.length);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// "2026-12-18" -> "18 Dec 2026" (uten tidssone: datoen er en kalenderdag).
export function dateText(iso, { year = true } = {}) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ''));
  if (!m || +m[2] < 1 || +m[2] > 12) return '';
  return `${+m[3]} ${MONTHS[+m[2] - 1]}${year ? ` ${m[1]}` : ''}`;
}

export const changesText = (n) => `${n} ${n === 1 ? 'change' : 'changes'}`;

// Linja under versjonsnummeret i lista til venstre.
export function versionSub(entry) {
  const when = entry.status === 'preview' ? 'Preview' : dateText(entry.date, { year: false });
  return `${when} · ${changesText(entry.items.length)}`;
}

// Nøkkel for «sett»: versjonen brukeren har (eller den nyeste) og antall punkter i den,
// så nye punkter i samme Preview-versjon gir prikk igjen. Stabil 0.1.2 får ikke prikk for Preview-punkter.
export function seenKey(appVersion, log = CHANGELOG) {
  const e = pickVersion(log, '', appVersion);
  return e ? `${e.version}:${e.items.length}` : '';
}
// Nøkkelen som skal lagres når en versjon vises: bare når det er versjonen brukeren har (eller den nyeste),
// ellers null. Åpner man en eldre versjon via lenke, blir prikken for den installerte versjonen stående.
export function seenOnShow(entry, appVersion, log = CHANGELOG) {
  const mine = pickVersion(log, '', appVersion);
  return entry && mine && entry.version === mine.version ? seenKey(appVersion, log) : null;
}
export const hasUnseen = (seen, appVersion, log = CHANGELOG) => !!seenKey(appVersion, log) && seen !== seenKey(appVersion, log);

// Teksten nederst til venstre i footeren.
export function versionLabel(appVersion) {
  const base = baseVersion(appVersion);
  if (!base) return 'Atlas';
  return `Atlas ${base}${isPreviewVersion(appVersion) ? ' Preview' : ''}`;
}

// Oppdateringsstatus i footeren (electron/updater.cjs). Bare det som betyr noe; ellers ingenting.
export function updateText(update) {
  switch (update?.status) {
    case 'current': return { text: 'Up to date', tone: 'pos' };
    case 'checking': return { text: 'Checking for updates', tone: '' };
    case 'downloading': return { text: update.version ? `Downloading ${update.version}` : 'Downloading update', tone: '' };
    case 'ready': return { text: update.version ? `${update.version} ready to install` : 'Update ready to install', tone: 'pos' };
    case 'error': return { text: 'Could not check for updates', tone: 'neg' };
    default: return null;
  }
}

// Formatsjekk for endringsloggen; gir en liste med feil (tom = ok). Brukes av testen.
export function problems(log = CHANGELOG) {
  const out = [];
  const seen = new Set();
  log.forEach((e, n) => {
    const at = `entry ${n} (${e?.version})`;
    if (!/^\d+\.\d+\.\d+$/.test(e?.version || '')) out.push(`${at}: version must be x.y.z`);
    if (seen.has(e?.version)) out.push(`${at}: duplicate version`);
    seen.add(e?.version);
    if (!['preview', 'released'].includes(e?.status)) out.push(`${at}: status must be preview or released`);
    if (!dateText(e?.date)) out.push(`${at}: date must be YYYY-MM-DD`);
    if (n > 0 && e?.status === 'preview' && log[n - 1]?.status !== 'preview') out.push(`${at}: preview versions must come before released ones`);
    if (n > 0 && log[n - 1]?.date < e?.date) out.push(`${at}: newest version must come first`);
    if (!Array.isArray(e?.items) || !e.items.length) out.push(`${at}: needs at least one item`);
    else if (e.items.length > MAX_ITEMS) out.push(`${at}: at most ${MAX_ITEMS} lines per version, start the next version`);
    if (!Array.isArray(e?.highlights) || e.highlights.length > 3) out.push(`${at}: highlights must be a list of at most 3`);
    for (const h of e?.highlights || []) if (!h?.title || !h?.text) out.push(`${at}: highlight needs title and text`);
    const texts = new Set();
    for (const it of e?.items || []) {
      const t = String(it?.text ?? '');
      if (!TYPES.some(([k]) => k === it?.type)) out.push(`${at}: bad type "${it?.type}" on "${t}"`);
      if (!AREAS.includes(it?.area)) out.push(`${at}: bad area "${it?.area}" on "${t}"`);
      if (!t.trim() || t.length > 110) out.push(`${at}: text must be 1–110 characters: "${t}"`);
      if (/\.$|!|\(#\d+\)|\bidea \d+/i.test(t)) out.push(`${at}: no full stop, "!", PR or idea numbers: "${t}"`);
      if (t && t[0] !== t[0].toUpperCase()) out.push(`${at}: start with a capital letter: "${t}"`);
      if (texts.has(t.toLowerCase())) out.push(`${at}: duplicate line "${t}"`);
      texts.add(t.toLowerCase());
    }
  });
  return out;
}

export { CHANGELOG };
