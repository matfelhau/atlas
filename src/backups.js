import { uiDate } from './labels.js';
// Tekst for backup-radene i Settings › Data (ren logikk, testes i test/backups-ui.test.mjs).

const KIND = { daily: 'Daily', update: 'Before update', manual: 'Manual', restore: 'Before restore' };

const date = (at) => uiDate(at, { day: 'numeric', month: 'short', year: 'numeric' });
const time = (at) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

// «18 Dec 2026, 02:15 · Daily · 312 sessions»
export function backupLabel(b) {
  const n = b.sessions === 1 ? '1 session' : `${b.sessions || 0} sessions`;
  return `${date(b.at)}, ${time(b.at)} · ${KIND[b.kind] || b.kind} · ${n}`;
}

// Teksten under «Backups». recovered: navnet på backupen dataene ble hentet fra ved oppstart.
export function backupSummary(list = [], recovered = null) {
  const base = 'Atlas saves a copy of your data every day and before each update. The last 14 days are kept.';
  const last = list[0] ? ` Latest: ${date(list[0].at)}, ${time(list[0].at)}.` : ' No backup yet.';
  const fix = recovered ? ' Your data file could not be read, so Atlas loaded the latest backup.' : '';
  return base + last + fix;
}
