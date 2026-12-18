// Visning av varslinnboksen i tittellinjen (data fra electron/inbox.cjs, via state.inbox).
import inboxLogic from '../electron/inbox.cjs';

export const { applyRead } = inboxLogic;
const read = inboxLogic.read;

// Faner i panelet: [id, etikett, hendelsestype]. Typene kommer fra electron/notify.cjs.
export const FILTERS = [['all', 'All', null], ['session', 'Sessions', 'session'], ['reset', 'Resets', 'reset'], ['wish', 'Banners', 'wish'], ['version', 'Patches', 'version'], ['events', 'Events', 'events'], ['stamina', 'Stamina', 'stamina'], ['scan', 'Scanner', 'scan'], ['check', 'To check', 'check']];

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
  return new Date(at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

// Nyeste først, filtrert på type (null/'all' = alle), gruppert per dag: [{ label, items: [{...item, unread}] }].
export function list(inbox, { type = 'all', now = Date.now() } = {}) {
  const { items, read: done } = read(inbox);
  const r = new Set(done);
  const groups = [];
  for (const i of items) {
    if (type && type !== 'all' && i.type !== type) continue;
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
