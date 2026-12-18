// Version-day mode (#93): rene hjelpere for Update day-blokken øverst på spillets Overview. Testes i test/version-day.test.mjs.
// Ingen timere: alt regnes fra "now" som sendes inn. Blokken lever fra vedlikeholdet er over til tre dager inn i versjonen.
import shared from '../electron/overview.cjs';
import { serverOf, versionOf, updateWindow, pullsFor, defaultChecklist, nextStep } from './updateDay.js';
import { localId } from './banners.js';

export const { withDismissed } = shared;
const DAY = 86_400_000;
export const DAYS = 3;

// Siste kjente versjon som har startet (patchdatoen er i dag eller før, på serveren), ellers null.
function currentVersion(game, now) {
  const s = serverOf(game);
  const today = new Date(now + (s ? s.offset : 0) * 3_600_000).toISOString().slice(0, 10);
  const started = (game?.patches?.known || []).filter((p) => Array.isArray(p) && typeof p[1] === 'string' && p[1] <= today);
  const k = started[started.length - 1];
  return k ? versionOf(game, k[0]) : null;
}

// null | { version, start, maintenanceEnd, estimated, daysIn }. dismissed = settings.dismissedVersion[spill].
// Aktiv fra vedlikeholdet er over (ellers serverens midnatt på patchdagen) og 3 dager frem; dag 0, 1 og 2.
export function versionDayState(game, now, dismissed = null) {
  const v = currentVersion(game, now);
  if (!v || dismissed === v.name) return null;
  const tz = v.server ? v.server.offset : 0;
  const midnight = Date.parse(`${v.date}T00:00:00Z`) - tz * 3_600_000;
  const win = updateWindow(v, tz);
  const start = win ? win.end : midnight;
  if (now < start || now >= midnight + DAYS * DAY) return null;
  return { version: v.name, start: midnight, maintenanceEnd: win ? win.end : null, estimated: win ? win.estimated : true, daysIn: Math.floor((now - midnight) / DAY) };
}

// Figurer på versjonens bannere som passer kontoen: [{ kind: 'new'|'rerun', charId, label, chip, when }].
// banners = bannerlisten (id-er som "hu_tao"), last = { id: { end } } for bannere som er over. roster/wishlist = appens id-er.
// Bare treff på ønskelisten eller det du eier tas med; ingenting gjettes. names = { appId: navn }.
export function forYou(version, banners, last, roster = [], wishlist = [], names = {}) {
  if (!version) return [];
  const list = (Array.isArray(banners) ? banners : []).filter((b) => b && b.version === version);
  const earlier = (Array.isArray(banners) ? banners : []).filter((b) => b && b.version !== version && Number.isFinite(b.start));
  const first = Math.min(...list.map((b) => b.start).filter(Number.isFinite));
  const own = new Set(roster || []), wish = new Set(wishlist || []);
  const out = [];
  const seen = new Set();
  for (const b of [...list].sort((a, z) => a.start - z.start)) {
    for (const id of [...(b.featured || []), ...(b.featuredRare || [])]) {
      const app = localId(id);
      if (seen.has(app) || !(own.has(app) || wish.has(app))) continue;
      seen.add(app);
      const ranBefore = !!last?.[id] || earlier.some((e) => e.start < first && [...(e.featured || []), ...(e.featuredRare || [])].includes(id));
      out.push({ kind: ranBefore ? 'rerun' : 'new', charId: app, label: names[app] || app, chip: wish.has(app) ? 'Wishlist' : 'Owned', when: b.start });
    }
  }
  return out;
}

// Endringer i planen som versjonen gir, fra data vi faktisk har: vedlikeholdskompensasjonen gir flere pulls.
// [{ title, sub, chip }]. Domene-dager og nye endgame-resets kommer når spilldataene har dem (spec 93).
export function planChanges(version, rate) {
  if (!version) return [];
  const out = [];
  const n = pullsFor(version.compensation, rate);
  if (n !== null && n >= 1) out.push({ title: 'Maintenance compensation', sub: `${version.compensation} ${version.currency || ''}`.trim(), chip: `${Math.floor(n)} more pulls` });
  return out;
}

// Do first i blokken: første åpne punkt på Update day-sjekklista for denne versjonen (#103, Maya M9), ellers null.
// ticks = state.updateDay[spill]. Versjonen har startet, så punkter for etter oppdateringen er med.
export function doFirstFor(game, name, ticks, currency = null) {
  const v = versionOf(game, name, currency);
  if (!v) return null;
  return nextStep(defaultChecklist(v), ticks?.[v.name], true);
}
