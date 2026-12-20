// Shared with the renderer. Folder access stays in main, using the injected filesystem.
const MAX_FOLDERS = 5, MAX_FILES = 3000, MAX_TAGS = 5000;
const GAP = 30000, PER_DAY = 20;
const SETTINGS = { defaults: { autoShots: false }, valid: { autoShots: v => typeof v === 'boolean' } };

const validFolder = dir => typeof dir === 'string' && dir.length <= 400 &&
  // Local folders only: opening a network path (\\server\share, //server/share) makes Windows send the
  // user's login hash to that server, and the path can come from an imported file (#474).
  /^(?:[a-z]:[\\/]|\/(?![\\/]))/i.test(dir) &&
  !dir.includes('\0') && !dir.split(/[\\/]/).includes('..');
const validKey = key => typeof key === 'string' && key.length > 0 && key.length <= 1000 &&
  !['__proto__', 'constructor', 'prototype'].includes(key);

function cleanTag(value) {
  if (!['pull', 'endgame', 'character', 'scenery'].includes(value?.tag)) return null;
  if (value.tag !== 'character') return { tag: value.tag, char: null };
  return typeof value.char === 'string' && value.char.trim() && value.char.length <= 100
    ? { tag: value.tag, char: value.char } : null;
}

function cleanGallery(value) {
  const dirs = Array.isArray(value?.folders) ? value.folders : [];
  const folders = [...new Set(dirs.filter(validFolder))].slice(0, MAX_FOLDERS);
  const tags = Object.entries(value?.tags || {}).map(([key, tag]) => [key, cleanTag(tag)])
    .filter(([key, tag]) => validKey(key) && tag).slice(-MAX_TAGS);
  const shots = Object.entries(value?.shots || {}).filter(([key, at]) => validKey(key) && Number.isFinite(at) && at >= 0)
    .sort((a, b) => b[1] - a[1]).slice(0, 500);
  return { folders, tags: Object.fromEntries(tags), shots: Object.fromEntries(shots) };
}

// Adding a path requires the native folder picker. IPC can only remove a folder or edit a tag.
function setGallery(all, gameIds, gameId, value) {
  if (!gameIds.includes(gameId)) return null;
  const next = cleanGallery(all?.[gameId]);
  if (next.folders.includes(value?.removeFolder)) {
    next.folders = next.folders.filter(dir => dir !== value.removeFolder);
  } else if (validKey(value?.tag?.key)) {
    const { key, tag } = value.tag;
    delete next.tags[key];
    if (tag !== null) {
      const item = cleanTag(value.tag);
      if (!item) return null;
      next.tags[key] = item;
      if (Object.keys(next.tags).length > MAX_TAGS) delete next.tags[Object.keys(next.tags)[0]];
    }
  } else return null;
  return { ...all, [gameId]: next };
}

const fileKey = (folder, name, mtime) => JSON.stringify([folder, name, mtime]);
const safeName = name => typeof name === 'string' && name.length > 0 && name.length <= 255 &&
  !/[\\/:*?"<>|\x00-\x1f]/.test(name) && !name.includes('..') && !/[. ]$/.test(name) &&
  !/^(con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(name);
const isImage = name => safeName(name) && /\.(png|jpe?g|webp)$/i.test(name);
const pad = n => String(n).padStart(2, '0');

function shotName(gameId, kind, now) {
  const d = new Date(now);
  const date = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
  const time = pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
  return ['atlas', gameId, date, time, kind].join('-') + '.png';
}
const kindOf = name => /^atlas-[a-z0-9-]+-\d{8}-\d{6}-(pull|endgame)\.png$/.exec(name)?.[1] || null;

function shouldCapture({ on, running, key, done, lastAt, today, now }) {
  return on === true && running === true && validKey(key) && !Object.hasOwn(done || {}, key) &&
    Number.isFinite(now) && (lastAt == null || now - lastAt >= GAP) && today >= 0 && today < PER_DAY;
}

async function listFolder(fs, dir, max = MAX_FILES) {
  let names;
  try { names = (await fs.readdir(dir)).filter(isImage); } catch { return { found: false, files: [] }; }
  const files = [];
  // Keep metadata I/O off Electron's main thread and bound simultaneous requests on large folders.
  for (let i = 0; i < names.length; i += 32) {
    await Promise.all(names.slice(i, i + 32).map(async name => {
      try {
        const stat = await fs.lstat(dir + '/' + name);
        if (stat.isFile() && Number.isFinite(stat.mtimeMs)) files.push({ name, at: stat.mtimeMs, size: stat.size });
      } catch { /* The file may have disappeared during refresh. */ }
    }));
  }
  files.sort((a, b) => b.at - a.at || a.name.localeCompare(b.name));
  return { found: true, files: files.slice(0, Math.min(MAX_FILES, max)) };
}

module.exports = { SETTINGS, MAX_FOLDERS, MAX_FILES, MAX_TAGS, GAP, PER_DAY, cleanGallery, setGallery,
  fileKey, safeName, isImage, shotName, kindOf, shouldCapture, listFolder };
