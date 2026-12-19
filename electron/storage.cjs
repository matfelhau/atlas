// Atlas storage (idé 163): how much disk space Atlas uses, split by kind, and a clean-up that only
// empties cache Atlas can make again. Everything is measured from the disk on request, never estimated.
// Node only, so it is tested with temp folders (test/storage.test.cjs).
const fs = require('fs');
const path = require('path');
const Backup = require('./backup.cjs');

// Folders Electron fills with cache. They are recreated by Chromium, so emptying them is always safe.
const CACHE_DIRS = ['Cache', 'Code Cache', 'GPUCache', 'DawnGraphiteCache', 'DawnWebGPUCache'];
// Deviation from spec 163: *.tmp files are never cleaned. They can be what is left of an atomic write of
// the profile, history, scans or a backup, and may be the only recoverable copy. TMP_AGE stays exported.
const TMP_AGE = 3_600_000;
const KINDS = ['data', 'backups', 'cache', 'shots', 'other'];
const MAX_ENTRIES = 50_000;
const MAX_DEPTH = 8;

// Total size of a folder. Symlinks are never followed and count 0. A missing folder counts 0.
// Gives { bytes, files }, or null when something cannot be read or the walk hits the entry or depth cap.
// skip(fullPath, stat) leaves an entry out; io is the fs.promises to use (a test can swap it).
async function sizeOf(folder, { max = MAX_ENTRIES, depth = MAX_DEPTH, skip = null, io = fs.promises } = {}) {
  const state = { entries: 0, bytes: 0, files: 0 };
  const visit = async (p, level) => {
    let st;
    try { st = await io.lstat(p); } catch (err) { if (err.code === 'ENOENT') return true; return false; }
    if (st.isSymbolicLink()) return true;
    if (skip && skip(p, st)) return true;
    if (++state.entries > max) return false;
    if (st.isFile()) { state.bytes += st.size; state.files++; return true; }
    if (!st.isDirectory()) return true;
    if (level >= depth) return false;
    let names;
    try { names = await io.readdir(p); } catch (err) { return err.code === 'ENOENT'; }
    for (const n of names) if (!(await visit(path.join(p, n), level + 1))) return false;
    return true;
  };
  return (await visit(folder, 0)) ? { bytes: state.bytes, files: state.files } : null;
}

const add = (a, b) => (a && b ? { bytes: a.bytes + b.bytes, files: a.files + b.files } : null);
const sum = async (list) => list.reduce((acc, r) => add(acc, r), { bytes: 0, files: 0 });

async function cacheUsage(dir, io) {
  const parts = [];
  for (const d of CACHE_DIRS) parts.push(await sizeOf(path.join(dir, d), { io }));
  return sum(parts);
}

async function dataUsage(dir, io) {
  let out = { bytes: 0, files: 0 };
  for (const f of Backup.FILES) out = add(out, await sizeOf(path.join(dir, f), { io }));
  return out;
}

async function otherUsage(dir, io) {
  let names;
  try { names = await io.readdir(dir); } catch (err) { return err.code === 'ENOENT' ? { bytes: 0, files: 0 } : null; }
  const handled = new Set([...Backup.FILES, ...CACHE_DIRS, Backup.DIR]);
  let out = { bytes: 0, files: 0 };
  for (const n of names) {
    if (handled.has(n)) continue;
    out = add(out, await sizeOf(path.join(dir, n), { io }));
  }
  return out;
}

async function backupsUsage(dir, io) {
  return sizeOf(path.join(dir, Backup.DIR), { io });
}

async function shotsUsage(pictures, gameIds, io) {
  if (!pictures) return { bytes: 0, files: 0 };
  let out = { bytes: 0, files: 0 };
  for (const id of gameIds) out = add(out, await sizeOf(path.join(pictures, 'Atlas', String(id)), { io }));
  return out;
}

// One row per backup file with a valid name, all from ONE snapshot (Backup.snapshot): readable, kept and
// canDelete always agree. Size from lstat. With any uncertain read no row gets a delete option.
async function backupRows(dir, io) {
  const folder = path.join(dir, Backup.DIR);
  const snap = Backup.snapshot(dir); // refuses a symlinked or non-directory folder: no rows
  const prot = Backup.protectionOf(snap);
  const kept = new Set(prot.names);
  const rows = [];
  for (const e of snap.entries) {
    const p = Backup.parseName(e.name);
    let st;
    try { st = await io.lstat(path.join(folder, e.name)); } catch { continue; }
    if (!st.isFile()) continue; // symlinks and folders are never listed or deleted
    const readable = e.state === 'ok';
    const isKept = kept.has(e.name);
    rows.push({ name: e.name, kind: p.kind, day: p.day, at: readable ? Number(e.pack.at) || 0 : 0, bytes: st.size, readable, kept: isKept, state: e.state, canDelete: !prot.uncertain && !isKept });
  }
  return rows.sort((a, b) => b.at - a.at || (a.name < b.name ? 1 : -1));
}

// The report the panel shows. bytes is a number or null (unknown, never 0).
async function usage(dir, { pictures = '', gameIds = [], now = Date.now(), io = fs.promises } = {}) {
  const measured = {
    data: await dataUsage(dir, io),
    backups: await backupsUsage(dir, io),
    cache: await cacheUsage(dir, io),
    shots: await shotsUsage(pictures, gameIds, io),
    other: await otherUsage(dir, io),
  };
  const kinds = KINDS.map((key) => ({ key, bytes: measured[key] ? measured[key].bytes : null, files: measured[key] ? measured[key].files : null, cleanable: key === 'cache' }));
  const exact = kinds.every((k) => k.bytes !== null);
  const total = kinds.reduce((n, k) => n + (k.bytes || 0), 0);
  const cache = kinds.find((k) => k.key === 'cache').bytes;
  return { at: now, total, exact, kinds, backups: await backupRows(dir, io), freeable: cache };
}

// Removes the contents of the fixed cache folders only. Never touches data,
// backups, screenshots or other files. A locked file is skipped and stays counted.
async function clean(dir, { now = Date.now(), clearSession = async () => {}, io = fs.promises } = {}) {
  // The data folder itself must be a real directory first: behind a link every cache folder is someone else's.
  // Checked before anything else: no measuring, no readdir and no clearSession callback for an unsafe root.
  try {
    const root = await io.lstat(dir);
    if (root.isSymbolicLink() || !root.isDirectory()) return { ok: true, freed: 0 };
  } catch { return { ok: true, freed: 0 }; }
  const before = await cacheUsage(dir, io);
  try { await clearSession(); } catch { /* the session cache is only a bonus */ }
  for (const d of CACHE_DIRS) {
    const folder = path.join(dir, d);
    try {
      const st = await io.lstat(folder);
      if (st.isSymbolicLink() || !st.isDirectory()) continue; // a symlinked cache folder is skipped
      for (const n of await io.readdir(folder)) {
        try { await io.rm(path.join(folder, n), { recursive: true, force: true }); } catch { /* locked: stays counted */ }
      }
    } catch { /* missing or unreadable */ }
  }
  const after = await cacheUsage(dir, io);
  // null means the amount could not be measured; the clean-up itself still ran.
  const freed = before && after ? Math.max(0, before.bytes - after.bytes) : null;
  return { ok: true, freed };
}

// Deletes one backup by name. Spec 163 protects the newest readable copy: with a corrupt newest copy
// the previous (readable) copy is refused as 'kept'; only the chosen copy is ever deleted (QA-368-01).
// Returns { ok: true } or { ok: false, reason }.
function deleteBackup(dir, name) {
  if (typeof name !== 'string' || !Backup.parseName(name)) return { ok: false, reason: 'name' };
  const folder = path.resolve(dir, Backup.DIR);
  let names;
  if (Backup.folderState(dir) === 'unsafe') return { ok: false, reason: 'path' }; // a symlinked folder is refused
  try {
    names = fs.readdirSync(folder);
  } catch { return { ok: false, reason: 'missing' }; }
  if (!names.includes(name)) return { ok: false, reason: 'missing' };
  const file = path.join(folder, name);
  if (path.dirname(path.resolve(file)) !== folder) return { ok: false, reason: 'path' };
  try { if (!fs.lstatSync(file).isFile()) return { ok: false, reason: 'path' }; } catch { return { ok: false, reason: 'missing' }; }
  // One uncertain read (EIO) means the protected copy may be unknown: refuse rather than guess.
  const prot = Backup.protectedState(dir);
  if (prot.uncertain || prot.names.includes(name)) return { ok: false, reason: 'kept' };
  try { fs.rmSync(file); } catch { return { ok: false, reason: 'missing' }; }
  return { ok: true };
}

module.exports = { CACHE_DIRS, TMP_AGE, KINDS, sizeOf, usage, clean, deleteBackup };
