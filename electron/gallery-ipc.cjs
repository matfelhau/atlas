// Main process only. Renderer IDs identify listed images, never arbitrary filesystem paths.
const path = require('node:path');
const { cleanGallery, setGallery, isImage, listFolder, fileKey, kindOf, MAX_FOLDERS, MAX_FILES } = require('./gallery.cjs');

function registerGallery({ ipcMain, games, fs, dialog, nativeImage, shell, pictures, data, save, demo }) {
  // games: listen eller en funksjon som gir gjeldende liste (egne spill kan legges til etter oppstart).
  const allowed = { includes: id => (typeof games === 'function' ? games() : games).some(g => g.id === id && g.features.includes('gallery')) };
  const current = id => cleanGallery(data().gallery?.[id]);
  const auto = id => path.join(pictures, 'Atlas', id);
  const listed = new Map();
  const handle = (channel, fn) => ipcMain.handle(channel, (_e, id, arg) => allowed.includes(id) ? fn(id, arg) : null);

  handle('gallery-list', async id => {
    const dirs = current(id).folders;
    const folders = [], files = [];
    const autoFolder = auto(id);
    for (const [index, folder] of [...dirs, autoFolder].entries()) {
      const automatic = index === dirs.length;
      const result = await listFolder(fs, folder);
      if (!automatic) folders.push({ path: folder, found: result.found });
      for (const f of result.files) {
        const kind = automatic ? kindOf(f.name) : null;
        const key = fileKey(folder, f.name, f.at);
        files.push({ ...f, key, folder, auto: !!kind, kind, id: { folder: automatic ? -1 : index, name: f.name, at: f.at, key } });
      }
    }
    files.sort((a, b) => b.at - a.at);
    files.length = Math.min(files.length, MAX_FILES);
    listed.set(id, new Set(files.map(f => f.key)));
    return { folders, autoFolder, files: !files.length && !dirs.length ? demo(id) : files };
  });

  async function resolve(id, ref) {
    if (!Number.isInteger(ref?.folder) || !isImage(ref.name)) return null;
    const dir = ref.folder === -1 ? auto(id) : data().gallery?.[id]?.folders?.[ref.folder];
    if (!dir || ref.key !== fileKey(dir, ref.name, ref.at) || !listed.get(id)?.has(ref.key)) return null;
    const file = path.join(dir, ref.name);
    try {
      const stat = await fs.lstat(file);
      return stat.isFile() && stat.mtimeMs === ref.at ? file : null;
    } catch { return null; }
  }

  handle('gallery-thumb', async (id, ref) => {
    const file = await resolve(id, ref);
    if (!file) return null;
    try {
      const image = nativeImage.createFromPath(file);
      if (image.isEmpty()) return null;
      return 'data:image/jpeg;base64,' + image.resize({ width: 480 }).toJPEG(82).toString('base64');
    } catch { return null; }
  });
  handle('gallery-open', async (id, ref) => {
    const file = await resolve(id, ref);
    if (!file) return false;
    return !(await shell.openPath(file));
  });
  handle('gallery-reveal', async (id, ref) => {
    const file = await resolve(id, ref);
    if (!file) return false;
    shell.showItemInFolder(file);
    return true;
  });
  handle('gallery-open-folder', async id => !(await shell.openPath(auto(id))));

  handle('gallery-add-folder', async id => {
    if (current(id).folders.length >= MAX_FOLDERS) return false;
    const result = await dialog.showOpenDialog({ properties: ['openDirectory'] });
    const dir = result.filePaths?.[0];
    if (result.canceled || !dir) return null;
    const item = current(id);
    const resolved = path.resolve(dir);
    if ([...item.folders, auto(id)].some(d => path.relative(d, resolved) === '')) return false;
    const next = cleanGallery({ ...item, folders: [...item.folders, dir] });
    if (!next.folders.includes(dir)) return false;
    data().gallery = { ...data().gallery, [id]: next };
    save();
    return true;
  });
  handle('set-gallery', (id, value) => {
    if (value?.tag && !listed.get(id)?.has(value.tag.key)) return false;
    const next = setGallery(data().gallery, allowed, id, value);
    if (!next) return false;
    data().gallery = next;
    if (value.removeFolder) listed.delete(id);
    save();
    return true;
  });
}

module.exports = { registerGallery };
