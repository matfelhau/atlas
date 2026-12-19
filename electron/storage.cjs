// Atlas storage (idé 163): how much disk space Atlas uses, split by kind, and a clean-up that only
// empties cache Atlas can make again. Everything is measured from the disk on request, never estimated.
// Node only, so it is tested with temp folders (test/storage.test.cjs).
const fs = require('fs');
const path = require('path');
const Backup = require('./backup.cjs');

// Folders Electron fills with cache. They are recreated by Chromium, so emptying them is always safe.
const CACHE_DIRS = ['Cache', 'Code Cache', 'GPUCache', 'DawnGraphiteCache', 'DawnWebGPUCache'];
const TMP_AGE = 3_600_000; // a *.tmp file younger than this may be a write in progress (writeAtomic in backup.cjs)
const KINDS = ['data', 'backups', 'cache', 'shots', 'other'];
const MAX_ENTRIES = 50_000;
const MAX_DEPTH = 8;

const isTmp = (name) => name.endsWith('.tmp');
const oldTmp = (name, st, now) => isTmp(name) && st.isFile() && st.mtimeMs <= now - TMP_AGE;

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

// Old *.tmp files directly in dir and in dir/backups: they count as cache, not as data or backups.
async function oldTmpFiles(dir, now, io) {
  const out = [];
  for (const folder of [dir, path.join(dir, Backup.DIR)]) {
    if (folder !== dir) {
      try { if (!(await io.lstat(folder)).isDirectory()) continue; } catch { continue; }
    }
    let names = [];
    try { names = await io.readdir(folder); } catch { continue; }
    for (const n of names) {
      if (!isTmp(n)) continue;
      const p = path.join(folder, n);
      try { const st = await io.lstat(p); if (oldTmp(n, st, now)) out.push({ p, st }); } catch { /* gone */ }
    }
  }
  return out;
}

async function cacheUsage(dir, now, io) {
  const parts = [];
  for (const d of CACHE_DIRS) parts.push(await sizeOf(path.join(dir, d), { io }));
  const tmps = await oldTmpFiles(dir, now, io).catch(() => null);
  parts.push(tmps ? { bytes: tmps.reduce((n, t) => n + t.st.size, 0), files: tmps.length } : null);
  return sum(parts);
}

async function dataUsage(dir, io) {
  let out = { bytes: 0, files: 0 };
  for (const f of Backup.FILES) out = add(out, await sizeOf(path.join(dir, f), { io }));
  return out;
}

async function otherUsage(dir, now, io) {
  let names;
  try { names = await io.readdir(dir); } catch (err) { return err.code === 'ENOENT' ? { bytes: 0, files: 0 } : null; }
  const handled = new Set([...Backup.FILES, ...CACHE_DIRS, Backup.DIR]);
  let out = { bytes: 0, files: 0 };
  for (const n of names) {
    if (handled.has(n)) continue;
    // Old *.tmp files directly in dir count as cache, so they are left out here.
    out = add(out, await sizeOf(path.join(dir, n), { io, skip: (p, st) => path.dirname(p) === dir && oldTmp(n, st, now) }));
  }
  return out;
}

async function backupsUsage(dir, now, io) {
  // Old *.tmp files in backups are cache, so the backups kind leaves them out.
  const folder = path.join(dir, Backup.DIR);
  return sizeOf(folder, { io, skip: (p, st) => path.dirname(p) === folder && oldTmp(path.basename(p), st, now) });
}

async function shotsUsage(pictures, gameIds, io) {
  if (!pictures) return { bytes: 0, files: 0 };
  let out = { bytes: 0, files: 0 };
  for (const id of gameIds) out = add(out, await sizeOf(path.join(pictures, 'Atlas', String(id)), { io }));
  return out;
}

// One row per backup file with a valid name: size from lstat, readable from Backup.load.
async function backupRows(dir, io) {
  const folder = path.join(dir, Backup.DIR);
  let names = [];
  try { names = await io.readdir(folder); } catch { return []; }
  const kept = new Set(Backup.protectedNames(dir));
  const rows = [];
  for (const name of names) {
    const p = Backup.parseName(name);
    if (!p) continue;
    let st;
    try { st = await io.lstat(path.join(folder, name)); } catch { continue; }
    if (!st.isFile()) continue; // symlinks and folders are never listed or deleted
    const pack = Backup.load(dir, name);
    rows.push({ name, kind: p.kind, day: p.day, at: pack ? Number(pack.at) || 0 : 0, bytes: st.size, readable: !!pack, kept: kept.has(name) });
  }
  return rows.sort((a, b) => b.at - a.at || (a.name < b.name ? 1 : -1));
}

// The report the panel shows. bytes is a number or null (unknown, never 0).
async function usage(dir, { pictures = '', gameIds = [], now = Date.now(), io = fs.promises } = {}) {
  const measured = {
    data: await dataUsage(dir, io),
    backups: await backupsUsage(dir, now, io),
    cache: await cacheUsage(dir, now, io),
    shots: await shotsUsage(pictures, gameIds, io),
    other: await otherUsage(dir, now, io),
  };
  const kinds = KINDS.map((key) => ({ key, bytes: measured[key] ? measured[key].bytes : null, files: measured[key] ? measured[key].files : null, cleanable: key === 'cache' }));
  const exact = kinds.every((k) => k.bytes !== null);
  const total = kinds.reduce((n, k) => n + (k.bytes || 0), 0);
  const cache = kinds.find((k) => k.key === 'cache').bytes;
  return { at: now, total, exact, kinds, backups: await backupRows(dir, io), freeable: cache };
}

// Removes the contents of the fixed cache folders and *.tmp files older than an hour. Never touches data,
// backups, screenshots or other files. A locked file is skipped and stays counted.
async function clean(dir, { now = Date.now(), clearSession = async () => {}, io = fs.promises } = {}) {
  const before = await cacheUsage(dir, now, io);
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
  for (const t of await oldTmpFiles(dir, now, io).catch(() => [])) {
    try { await io.rm(t.p, { force: true }); } catch { /* locked */ }
  }
  const after = await cacheUsage(dir, now, io);
  // null means the amount could not be measured; the clean-up itself still ran.
  const freed = before && after ? Math.max(0, before.bytes - after.bytes) : null;
  return { ok: true, freed };
}

// Deletes one backup by name. Returns { ok: true } or { ok: false, reason }.
function deleteBackup(dir, name) {
  if (typeof name !== 'string' || !Backup.parseName(name)) return { ok: false, reason: 'name' };
  const folder = path.resolve(dir, Backup.DIR);
  let names;
  try {
    if (!fs.lstatSync(folder).isDirectory()) return { ok: false, reason: 'path' }; // lstat: a symlinked folder is refused
    names = fs.readdirSync(folder);
  } catch { return { ok: false, reason: 'missing' }; }
  if (!names.includes(name)) return { ok: false, reason: 'missing' };
  const file = path.join(folder, name);
  if (path.dirname(path.resolve(file)) !== folder) return { ok: false, reason: 'path' };
  try { if (!fs.lstatSync(file).isFile()) return { ok: false, reason: 'path' }; } catch { return { ok: false, reason: 'missing' }; }
  if (Backup.protectedNames(dir).includes(name)) return { ok: false, reason: 'kept' };
  try { fs.rmSync(file); } catch { return { ok: false, reason: 'missing' }; }
  return { ok: true };
}

module.exports = { CACHE_DIRS, TMP_AGE, KINDS, sizeOf, usage, clean, deleteBackup };
