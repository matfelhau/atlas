import { uiDate } from './labels.js';
// Idé 163: texts for Settings › Data › Atlas storage (pure, tested in test/storage-ui.test.mjs).

export const KINDS = ['data', 'backups', 'cache', 'shots', 'other'];
const MB = 1024 * 1024;
const GB = MB * 1024;
const BACKUP_KIND = { daily: 'Daily', update: 'Before update', manual: 'Manual', restore: 'Before restore' };
const LABELS = { data: 'Your data', backups: 'Backups', cache: 'App cache', shots: 'Automatic screenshots', other: 'Other files' };
const HINTS = {
  data: 'Sessions, builds and notes. Never cleared.',
  cache: 'Safe to clear. Atlas makes it again.',
  shots: 'Your pictures. Atlas never deletes them.',
  other: 'Settings and downloaded game info. Never cleared.',
};
const time = (at) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

// "Unknown", "0 MB", "Less than 1 MB", "600 MB", "1.2 GB". Units of 1,024.
export function bytesText(n) {
  if (n === null || n === undefined || !Number.isFinite(n) || n < 0) return 'Unknown';
  if (n === 0) return '0 MB';
  if (n < MB) return 'Less than 1 MB';
  const mb = Math.round(n / MB);
  if (mb < 1000) return `${mb} MB`;
  return `${(n / GB).toFixed(1)} GB`;
}

export const summaryText = () => 'See how much space Atlas uses on this PC and clear cache it can make again.';
export const totalText = (report) => (report.exact ? bytesText(report.total) : `At least ${bytesText(report.total)}`);
export const measuredText = (at) => `Measured ${time(at)}`;
const copies = (n) => (n === 1 ? '1 copy' : `${n} copies`);

export function kindRows(report) {
  const known = report.kinds.reduce((n, k) => n + (k.bytes || 0), 0);
  return KINDS.map((key) => {
    const k = report.kinds.find((x) => x.key === key) || { bytes: null };
    const unknown = k.bytes === null || k.bytes === undefined;
    const pct = unknown || !known ? 0 : Math.round((k.bytes / known) * 1000) / 10;
    const hint = key === 'backups' ? `${copies((report.backups || []).length)}. Listed below.` : HINTS[key];
    return { key, label: LABELS[key], hint, size: bytesText(unknown ? null : k.bytes), pct, unknown };
  });
}

export const backupsNote = (report) => {
  const k = report.kinds.find((x) => x.key === 'backups');
  return `${copies((report.backups || []).length)} · ${bytesText(k ? k.bytes : null)}`;
};

export function backupRow(b) {
  const title = b.readable
    ? `${uiDate(b.at, { day: 'numeric', month: 'short', year: 'numeric' })}, ${time(b.at)} · ${BACKUP_KIND[b.kind] || b.kind}`
    : b.name;
  return { title, size: bytesText(b.bytes), canPreview: !!b.readable, canDelete: !b.kept && b.canDelete !== false, chip: b.kept ? 'Kept' : b.readable || b.state === 'unknown' ? '' : 'Unreadable' };
}

export const canClean = (report) => Number.isFinite(report.freeable) && report.freeable > 0;
export const cleanLabel = (report) => (canClean(report) ? `Clean up ${bytesText(report.freeable)}` : 'Nothing to clean up');

// freed: bytes from storage-clean (null when it could not be measured). report: the report after the clean-up.
export function cleanedText(freed, report) {
  if (freed === null || freed === undefined) return 'Cache cleared.';
  const rest = report?.freeable;
  return `Freed ${bytesText(freed)}.` + (Number.isFinite(rest) && rest > 0 ? ` ${bytesText(rest)} is in use by Atlas right now.` : '');
}
