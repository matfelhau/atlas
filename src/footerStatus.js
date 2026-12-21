import { uiDate, shortGame } from './labels.js';
import { updateText } from './changelog.js';
import { checks, forGame } from './scannerHealth.js';

// Statuslinjen til høyre i footeren (docs/specs/169.md). Rene funksjoner; ingenting tikker.
// Hvert element: { id, text, tone: '' | 'due' | 'neg', href: string | null }.
export const BACKUP_LATE = 48 * 3600 * 1000;
const DATA = '#/settings/data';

const ok = (t) => typeof t === 'number' && Number.isFinite(t);
const dayStart = (t, back = 0) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime(); };
const clock = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

// "today 14:05", "yesterday 14:05" eller "18 Dec" (lokale kalenderdager).
export function whenText(at, now = Date.now()) {
  if (at >= dayStart(now)) return `today ${clock(at)}`;
  if (at >= dayStart(now, 1)) return `yesterday ${clock(at)}`;
  return uiDate(at, { day: 'numeric', month: 'short' });
}

// 'due' er den rolige markeringen for gammelt eller manglende; rødt bare når en backup faktisk feilet.
export function backupItem(backups, now = Date.now(), failed = false) {
  if (failed) return { id: 'backup', text: 'Backup failed', tone: 'neg', href: DATA };
  const at = (Array.isArray(backups) ? backups : []).map((b) => b?.at).filter(ok).sort((a, b) => b - a)[0];
  if (at === undefined) return { id: 'backup', text: 'No backup yet', tone: 'due', href: DATA };
  const when = whenText(at, now);
  if (now - at > BACKUP_LATE) return { id: 'backup', text: `Last backup ${when}`, tone: 'due', href: DATA };
  return { id: 'backup', text: `Backed up ${when}`, tone: '', href: null };
}

export function bannersItem(at, now = Date.now()) {
  return { id: 'banners', text: ok(at) && at > 0 ? `Banners checked ${whenText(at, now)}` : 'Banners not checked yet', tone: '', href: null };
}

export function scannerItem(state) {
  const info = state?.scanner || {};
  if (!Object.keys(info).length) return null;
  const item = (text, tone = '', href = null) => ({ id: 'scanner', text, tone, href });
  if (!state.settings?.scanner) return item('Scanner off');
  if (Object.values(info).some((i) => i?.yields)) return item('Scanner paused');
  const game = (state.games || []).find((g) => info[g.id]?.running);
  if (!game) return item('Scanner idle');
  const i = info[game.id];
  const layout = checks(forGame(state.scanlog, game.id), { gameName: shortGame(game), scannerOn: true, running: true, size: i.size || null, sizeAt: i.sizeAt || null, cost: i.cost || null }).find((c) => c.id === 'layout');
  if (layout?.state === 'warn') return item('Scanner may not match', 'neg', `#/game/${game.id}/scanner/health`);
  return item(`Scanner on · ${shortGame(game)}`);
}

export function errorsItem(n) {
  const k = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  if (!k) return { id: 'errors', text: 'No new errors', tone: '', href: null };
  return { id: 'errors', text: k === 1 ? '1 new error' : `${k} new errors`, tone: 'neg', href: DATA };
}

export function items(state, now = Date.now()) {
  const up = updateText(state?.update);
  return [
    up && { id: 'update', text: up.text, tone: up.tone, href: null },
    backupItem(state?.backups, now, state?.health?.backupFailed === true),
    bannersItem(state?.health?.bannersAt, now),
    scannerItem(state),
    errorsItem(state?.health?.newErrors),
  ].filter(Boolean);
}
