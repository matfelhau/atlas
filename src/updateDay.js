import { uiDate } from './labels.js';
// Update day: rene hjelpere for oppdateringsdagen (Versions › Update day). Testes i test/update-day.test.mjs.
// Tider lagres i servertid (patches.open og maintenance i spillfilen) og vises i lokal tid. Ingenting leses fra spillet,
// og ingen timere: alt regnes fra "now" som sendes inn. Lagring og validering ligger i electron/updateday.cjs.
import updateday from '../electron/updateday.cjs';

export const { ITEM_IDS, applyTick, read } = updateday;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
export const USUAL_HOURS = 5; // vanlig lengde på vedlikehold når vinduet ikke er bekreftet (vises alltid som estimert)

// Servertid for et spill: { offset: timer fra UTC, open: 'HH:MM' } fra patches.open ('11:00 UTC+8'), ellers null.
export function serverOf(game) {
  const m = /^(\d{1,2}:\d{2}) UTC([+-]\d{1,2})$/.exec(game?.patches?.open || '');
  return m ? { open: m[1].padStart(5, '0'), offset: Number(m[2]) } : null;
}

// En kjent patch som { name, date, server, maintenance, compensation, predownload, currency }; null hvis ukjent.
export function versionOf(game, name, currency = null) {
  const k = (game?.patches?.known || []).find((p) => p[0] === name);
  if (!k) return null;
  return { name: k[0], date: k[1], server: serverOf(game), ...(k[2] || {}), currency };
}

const at = (date, hhmm, offset) => {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  return Date.UTC(y, mo - 1, d, h, mi) - offset * HOUR;
};

// Vedlikeholdsvinduet som tidspunkter (ms siden 1970): { start, end, compMailAt, bannersAt, estimated }.
// tz = serverens avvik fra UTC i timer (8 for UTC+8). Tider i version.maintenance er servertid ("HH:MM") på patchdagen.
// Uten bekreftet vindu regnes det fra åpningstiden (version.server.open) og en vanlig lengde, og estimated er true.
// Gir null når verken vindu eller åpningstid finnes. Kompensasjonsmail og nye bannere kommer når serverne er oppe igjen.
export function updateWindow(version, tz) {
  if (!version || typeof version.date !== 'string' || !Number.isFinite(tz)) return null;
  const m = version.maintenance;
  let start, end, estimated;
  if (m) {
    start = at(version.date, m.start, tz);
    end = at(version.date, m.end, tz);
    if (end <= start) end += DAY; // vedlikehold over midnatt
    estimated = m.confirmed !== true;
  } else if (version.server?.open) {
    end = at(version.date, version.server.open, tz);
    start = end - USUAL_HOURS * HOUR;
    estimated = true;
  } else return null;
  return { start, end, compMailAt: end, bannersAt: end, estimated };
}

// Klokkeslett "HH:MM" og dato ("Tue 5 Jan") i en tidssone (IANA-navn; uten navn brukes maskinens).
export const clockIn = (ms, zone) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone }).format(ms);
export const dateIn = (ms, zone) => uiDate(ms, { weekday: 'short', day: 'numeric', month: 'short', timeZone: zone });
// "YYYY-MM-DD" til dato uten tidssoneforskyvning ("Sun 3 Jan").
export const dayLabel = (iso) => dateIn(Date.parse(`${iso}T12:00:00Z`), 'UTC');
export const serverLabel = (tz) => `UTC${tz < 0 ? '-' : '+'}${Math.abs(tz)}`;

// Dagens dato ("YYYY-MM-DD") på serveren.
const serverDay = (now, tz) => new Date(now + tz * HOUR).toISOString().slice(0, 10);
// Hele dager fra serverens dato i dag til patchdagen.
export const daysAway = (version, now, tz) => Math.round((Date.parse(version.date) - Date.parse(serverDay(now, tz))) / DAY);

// Dager til det headline viser: lokal dag for vedlikeholdsstart når vinduet er kjent, ellers serverens patchdag.
export function daysToUpdate(version, win, now, tz) {
  if (!win || !Number.isFinite(win.start)) return daysAway(version, now, tz);
  const day = (t) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  return Math.round((day(win.start) - day(now)) / DAY);
}

// Neste kunngjorte versjon: første kjente patch som ikke er før dagens (server)dato. Null hvis ingen er kunngjort.
export function nextVersion(game, now, currency = null) {
  const s = serverOf(game);
  const today = serverDay(now, s ? s.offset : 0);
  const k = (game?.patches?.known || []).find((p) => p[1] >= today);
  return k ? versionOf(game, k[0], currency) : null;
}

// Forrige patch (siste som er før neste, eller siste kjente hvis ingen er kunngjort) som versjon, ellers null.
export function lastVersion(game, now, currency = null) {
  const next = nextVersion(game, now, currency);
  const known = game?.patches?.known || [];
  const before = next ? known.filter((p) => p[1] < next.date) : known;
  const k = before[before.length - 1];
  return k ? versionOf(game, k[0], currency) : null;
}

// Sjekklisten for en versjon: [{ id, label, sub, when: 'before'|'after' }]. when 'after' betyr at punktet bare gir mening
// etter oppdateringen. currency = spillets korte navn på premiumvalutaen ("primos").
export function defaultChecklist(version) {
  const cur = version?.currency || 'currency';
  const v = version?.name || '';
  return [
    { id: 'download', label: `Download the ${v} client`, sub: version?.predownload ? `Pre-download from ${dayLabel(version.predownload)}` : null, when: 'before' },
    { id: 'compensation', label: 'Claim maintenance compensation', sub: Number.isFinite(version?.compensation) ? `${version.compensation} ${cur}, in-game mail` : null, when: 'before' },
    { id: 'event-primos', label: `Collect new-version event ${cur}`, sub: null, when: 'after' },
    { id: 'scan-roster', label: 'Scan roster after the update', sub: null, when: 'before' },
  ];
}

// Første punkt som ikke er krysset av (done = { punkt: true }), ellers null. Rekkefølgen er listens.
// started (valgfri, standard true): false hopper over punkter som bare gjelder etter oppdateringen (when 'after').
export function nextStep(items, done, started = true) {
  const d = done && typeof done === 'object' ? done : {};
  return (Array.isArray(items) ? items : []).find((i) => i && !d[i.id] && (started || i.when !== 'after')) || null;
}

// Til Do first på Overview (#93): neste åpne punkt for neste kunngjorte versjon, eller null. ticks = state.updateDay[spill].
export function doFirst(game, ticks, now, currency = null) {
  const v = nextVersion(game, now, currency);
  if (!v) return null;
  const w = updateWindow(v, v.server ? v.server.offset : 0);
  const step = nextStep(defaultChecklist(v), ticks?.[v.name], !w || now >= w.start);
  return step ? { version: v.name, item: step } : null;
}

// Tidligere oppdateringer, nyeste først: [{ version, date, comp, state }]. versions = [{ name, date, compensation? }].
// claims = lagret updateDay for spillet. "claimed" = kompensasjon avkrysset; "missed" = Atlas har ført andre punkter for
// versjonen men ikke kompensasjonen; "unknown" = ingen avkrysninger (Atlas var ikke i bruk da, eller ingen ble ført).
export function history(versions, claims) {
  const c = claims && typeof claims === 'object' ? claims : {};
  return [...(Array.isArray(versions) ? versions : [])]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .map((v) => {
      const t = c[v.name];
      const has = t && typeof t === 'object' && Object.keys(t).length > 0;
      return { version: v.name, date: v.date, comp: Number.isFinite(v.compensation) ? v.compensation : null, state: t?.compensation ? 'claimed' : has ? 'missed' : 'unknown' };
    });
}

// Tidligere patcher som versjoner til history(): alle kjente patcher før neste (eller alle hvis ingen er kunngjort).
export function pastVersions(game, now) {
  const next = nextVersion(game, now);
  return (game?.patches?.known || []).filter((p) => !next || p[1] < next.date).map((p) => ({ name: p[0], date: p[1], compensation: p[2]?.compensation }));
}

// Timeplanen for dagen: [{ at, title, text }] i tidsrekkefølge. Alle tidspunkter er ms; vises i lokal tid av siden.
export function dayRows(version, win) {
  if (!win) return [];
  const cur = version.currency || 'currency';
  const rows = [
    { key: 'down', at: win.start, title: 'Servers go down', text: version.predownload ? `Update the client before this if you can. Pre-download opens ${dayLabel(version.predownload)}.` : 'Update the client before this if you can.' },
    { key: 'up', at: win.end, title: 'Servers back up', text: win.estimated ? 'Estimated from the last updates.' : 'Confirmed from the official notice.' },
  ];
  if (Number.isFinite(version.compensation)) rows.push({ key: 'mail', at: win.compMailAt, title: 'Compensation mail arrives', text: `${version.compensation} ${cur}, claim it in the in-game mail.` });
  rows.push({ key: 'banners', at: win.bannersAt, title: 'New banners start', text: `Version ${version.name} banners go live.` });
  return rows.sort((a, b) => a.at - b.at);
}

// Antall pulls en sum tilsvarer (ett siffer, uten ,0): 300 / 160 = 1.9.
export const pullsFor = (amount, rate) => (Number.isFinite(amount) && Number.isFinite(rate) && rate > 0 ? Math.round((amount / rate) * 10) / 10 : null);

// Teksten for vinduet: "02:00 – 07:00", med "~" foran når vinduet er et estimat og "–" når det mangler.
// clock er funksjonen som gjør et tidspunkt om til klokkeslett.
export function windowLabel(win, clock) {
  if (!win || !Number.isFinite(win.start) || !Number.isFinite(win.end)) return '–';
  const text = `${clock(win.start)} – ${clock(win.end)}`;
  return win.estimated ? `~${text}` : text;
}

// Do first på Overview lenker til selve raden (#93): lenka lagrer id-en, og Update day scroller til raden og gir den fokus.
export const FOCUS_KEY = 'atlas.focusRow';
export const rowId = (id) => `ud-row-${id}`;
// store = sessionStorage, doc = document. Returnerer true når raden ble funnet og fokusert; nøkkelen ryddes alltid.
export function focusPending(store, doc) {
  let id = null;
  try { id = store?.getItem(FOCUS_KEY); store?.removeItem(FOCUS_KEY); } catch { return false; }
  const el = id && doc?.getElementById(rowId(id));
  if (!el) return false;
  el.scrollIntoView?.({ block: 'center' });
  el.focus?.();
  return true;
}
