import { uiDate, shortGame } from './labels.js';
import { duration } from './time.js';
// Tekst for backup-radene i Settings › Data (ren logikk, testes i test/backups-ui.test.mjs).

const KIND = { daily: 'Daily', update: 'Before update', manual: 'Manual', restore: 'Before restore' };

const date = (at) => uiDate(at, { day: 'numeric', month: 'short', year: 'numeric' });
const time = (at) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

// «18 Dec 2026, 02:15 · Daily · 312 sessions»
export function backupLabel(b) {
  const { sessions = 0 } = b;
  const n = sessions === null ? 'Sessions: Unknown' : sessions === 1 ? '1 session' : `${sessions} sessions`;
  return `${date(b.at)}, ${time(b.at)} · ${KIND[b.kind] || b.kind} · ${n}`;
}

// Teksten under «Backups». recovered: navnet på backupen dataene ble hentet fra ved oppstart.
export function backupSummary(list = [], recovered = null) {
  const base = 'Atlas saves a copy of your data every day and before each update. The last 14 days are kept.';
  const last = list[0] ? ` Latest: ${date(list[0].at)}, ${time(list[0].at)}.` : ' No backup yet.';
  const fix = recovered ? ' Your data file could not be read, so Atlas loaded the latest backup.' : '';
  return base + last + fix;
}

// Idé 155: Settings › Data › Preview restore.
export const SECTION_LABELS = {
  owned: 'Owned characters', wishlist: 'Wishlist', goals: 'Goals', teams: 'Teams', targets: 'Build targets', obtained: 'Obtained', plan: 'Upgrade plan',
  pulls: 'Pulls', checklist: 'Checklist', updateDay: 'Update day', events: 'Events', stamina: 'Stamina', savings: 'Savings', spending: 'Spending', notified: 'Notifications sent',
  notes: 'Notes', journal: 'Journal', versionNotes: 'Version notes', profile: 'Profile', inbox: 'Inbox', pins: 'Pins', weeklyBosses: 'Weekly bosses', story: 'Story',
  eventLog: 'Event log', gear: 'Gear', charNotes: 'Character notes', bag: 'Bag', dailyRead: 'Daily reads', sessionPlan: 'Session plan', resinLog: 'Resin log', realm: 'Realm', scanlog: 'Scan log',
  review: 'Review', valuehist: 'Value history', cooldowns: 'Cooldowns', checkin: 'Check-in', walletLog: 'Wallet log', shelf: 'Game shelf', played: 'Played log', livestream: 'Livestream',
  buildHistory: 'Build history', seasons: 'Seasons', settings: 'Settings',
};
export const sectionLabel = (key) => SECTION_LABELS[key] || key;

// «Genshin · Wed 16 Dec, 21:10 · 1h 40m». games: spillene fra state.games (id, short, name).
export function sessionRow(row, games = []) {
  const g = games.find((x) => x.id === row.game);
  const day = uiDate(row.start, { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
  return `${g ? shortGame(g) : row.game} · ${day}, ${time(row.start)} · ${duration(Math.max(0, row.end - row.start))}`;
}

const items = (n) => (n === 1 ? '1 item' : `${n} items`);
// «Wishlist · 7 items now, 6 in the backup». Uten tall: «Wishlist · differs».
export const sectionRow = (row) => (Number.isFinite(row.from) && Number.isFinite(row.to)
  ? `${sectionLabel(row.key)} · ${items(row.from)} now, ${row.to} in the backup`
  : `${sectionLabel(row.key)} · differs`);

const REASONS = { unreadable: () => 'Not readable', format: () => 'Unknown format', type: (p) => `Wrong type: ${p.key}`, sessions: (p) => `Bad session rows: ${p.count}` };
// «atlas-data.json · Wrong type: sessions»
export const problemText = (p) => `${p.file ? `${p.file} · ` : ''}${(REASONS[p.reason] || REASONS.unreadable)(p)}`;

export const clock = time;
export const longDate = (at) => uiDate(at, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).replace(',', '');
export const kindLine = (kind, n) => (kind === 'sessions' && n === 1 ? '1 session' : kind === 'sessions' ? `${n} sessions` : kind === 'builds' && n === 1 ? '1 build' : kind === 'games' && n === 1 ? '1 game' : kind === 'sections' && n === 1 ? '1 section' : `${n} ${kind}`);

// Backupen forhåndsvisningen gjelder. pick er navnet brukeren (eller forhåndsvisningen) har festet;
// uten pick brukes den nyeste. gone: den festede backupen er borte (slettet av opprydding), og da kan ingenting gjenopprettes.
export const pinBackup = (list = [], pick = '') => pick || list[0]?.name || '';
export function chooseBackup(list = [], pick = '') {
  if (!pick) return { name: list[0]?.name || '', gone: false };
  return list.some((b) => b.name === pick) ? { name: pick, gone: false } : { name: '', gone: true };
}
