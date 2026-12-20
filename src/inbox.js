import { uiDate } from './labels.js';
// Visning av varslinnboksen i tittellinjen (data fra electron/inbox.cjs, via state.inbox).
import inboxLogic from '../electron/inbox.cjs';
import notifyGroups from '../electron/notifygroups.cjs';

export const { applyRead } = inboxLogic;
const read = inboxLogic.read;

// Filtre i panelet: [id, etikett, typer]. Typer er null (alle) eller en gruppe typer fra electron/notifygroups.cjs (Bell filter groups, spec 126).
export const FILTERS = notifyGroups.GROUPS;

// Antall uleste (alle typer, også holdte).
export function unreadCount(inbox) {
  const { items, read: done } = read(inbox);
  const r = new Set(done);
  return items.filter((i) => !r.has(i.key)).length;
}

// Dagnavn for et tidspunkt, i brukerens lokale tid: Today / Yesterday / ukedag + dato.
export function dayLabel(at, now) {
  const day = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const diff = Math.round((day(now) - day(at)) / 864e5);
  if (diff <= 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return uiDate(at, { weekday: 'short', day: 'numeric', month: 'short' });
}

// Nyeste først, filtrert på filter-id (null/'all' = alle, ellers gruppen i FILTERS), gruppert per dag: [{ label, items: [{...item, unread}] }].
export function list(inbox, { type = 'all', now = Date.now() } = {}) {
  const { items, read: done } = read(inbox);
  const r = new Set(done);
  const groups = [];
  for (const i of items) {
    if (type && !notifyGroups.matches(type, i.type)) continue;
    const label = dayLabel(i.at, now);
    let g = groups[groups.length - 1];
    if (!g || g.label !== label) groups.push((g = { label, items: [] }));
    g.items.push({ ...i, unread: !r.has(i.key) });
  }
  return groups;
}

// "4 min" / "2 h" / klokkeslett for eldre enn et døgn.
export function ago(at, now) {
  const m = Math.floor((now - at) / 60e3);
  if (m < 1) return 'now';
  if (m < 60) return `${m} min`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} h`;
  return new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

// Panelet under bjella er position: fixed, så tittellinjens overflow: hidden ikke klipper det bort.
// Ankret til høyre kant av knappen, 6 px under, og alltid helt innenfor vinduet med 8 px marg.
// rect og winW er skjermpiksler; scale er tekststørrelsen (zoom på .app), som også ganger opp top/right,
// så svaret deles på den.
export const PANEL_WIDTH = 340;
export function panelPos(rect, winW, scale = 1, width = PANEL_WIDTH) {
  const s = scale > 0 ? scale : 1;
  const w = winW / s;
  const right = Math.min(Math.max(8, (winW - rect.right) / s), Math.max(8, w - width - 8));
  return { top: Math.round((rect.bottom + 6) / s), right: Math.round(right) };
}
