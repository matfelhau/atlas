import path from 'node:path';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { shotName } from './lib.mjs';

const sizes = [1000, 1280, 1600];
const file = (name, width) => name + '-' + width + '.jpg';

const digest = value => createHash('sha256').update(value).digest('hex');
const revision = /^[a-f0-9]{40}$/;

export function openGallery(dir, root, sha) {
  if (!revision.test(sha)) throw Error('Missing revision');
  const previous = path.resolve(dir) + '-previous';
  let old = {};
  try {
    old = JSON.parse(fs.readFileSync(path.join(previous, 'images.json'), 'utf8')) ?? {};
  } catch { /* Cold cache or unreadable manifest. */ }
  const dist = path.join(root, 'dist');
  // JS bundles change on nearly every build. Compare their rendered output instead.
  const assets = fs.readdirSync(dist, {recursive: true}).sort()
    .filter(f => !/\.(js|map|html)$/.test(f) && fs.statSync(path.join(dist, f)).isFile())
    .map(f => [f, digest(fs.readFileSync(path.join(dist, f)))]);
  const shared = digest(JSON.stringify([assets, fs.readFileSync(path.join(root, 'index.html'), 'utf8'),
    fs.readFileSync(import.meta.filename, 'utf8'), process.env.ImageVersion, process.versions.node]));
  return { dir, rows: [], previous, old, revision: sha, shared, images: {} };
}

async function viewSignature() {
  await document.fonts.ready;
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const root = document.getElementById('root');
  if (!root || !root.childElementCount || document.querySelector('canvas, video, iframe, object, embed')) return null;
  if ([...document.images].some(img => !img.complete || !img.naturalWidth || /^https?:/.test(img.currentSrc))) return null;
  const controls = [...document.querySelectorAll('input,textarea,select')].map(e => [e.value, e.checked]);
  const geometry = [...root.querySelectorAll('*')].map(e => {
    const r = e.getBoundingClientRect();
    return [r.x, r.y, r.width, r.height, e.scrollTop, e.scrollLeft];
  });
  return JSON.stringify([document.documentElement.className, document.body.innerHTML, controls, geometry,
    [...document.querySelectorAll('style')].map(e => e.textContent), devicePixelRatio, navigator.userAgent]);
}

export async function capture(page, dir, hash, archive) {
  const original = page.viewportSize();
  const name = shotName(hash) + '-' + digest(hash).slice(0, 12);
  const sources = {};
  try {
    for (const width of sizes) {
      await page.setViewportSize({ width, height: 800 });
      const view = await page.evaluate(viewSignature);
      const key = file(name, width);
      const dest = path.join(dir, key);
      const signature = view && archive ? digest(archive.shared + view) : null;
      const prior = archive?.old?.[key];
      if (signature && prior?.signature === signature && revision.test(prior.source)) {
        try {
          const bytes = fs.readFileSync(path.join(archive.previous, key));
          if (bytes.length && digest(bytes) === prior.checksum) {
            fs.writeFileSync(dest, bytes);
            archive.images[key] = prior;
            sources[width] = prior.source;
            continue;
          }
        } catch { /* Missing image: take a fresh one. */ }
      }
      await page.screenshot({ path: dest, type: 'jpeg', quality: 85, animations: 'disabled', timeout: 15000 });
      if (archive) {
        sources[width] = archive.revision;
        archive.images[key] = { signature, source: archive.revision, checksum: digest(fs.readFileSync(dest)) };
      }
    }
  } finally {
    await page.setViewportSize(original);
  }
  return { name, hash, sources };
}

const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function gallery(rows, sha) {
  if (!rows.length || new Set(rows.map(r => r.name)).size !== rows.length) throw Error('Empty or duplicate gallery');
  if (!/^[a-f0-9]{40}$/.test(sha)) throw Error('Missing revision');
  const cards = rows.map(({name, hash, sources}) => {
    if (!/^[a-z0-9_-]+$/i.test(name)) throw Error('Invalid image name');
    const images = sizes.map(width => {
      const src = file(name, width);
      const source = sources?.[width] ?? sha;
      if (!revision.test(source)) throw Error('Invalid source');
      return `<a href="${src}">${width} × 800 · ${source === sha ? 'Captured' : 'Reused'} ${source.slice(0,8)}<img loading="lazy" src="${src}" alt="Open ${width} px view"></a>`;
    });
    return `<section><h2>${escape(hash)}</h2><div>${images.join('')}</div></section>`;
  });
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Atlas · Screenshot gallery</title><style>
body{background:#111217;color:#eee;font:15px system-ui;margin:3vw;overflow-wrap:anywhere}
div{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
a{color:#bcb9ff}img{display:block;width:100%;margin-top:8px}section{margin:40px 0}
@media(max-width:800px){div{grid-template-columns:1fr}}
</style><h1>Atlas · Screenshot gallery</h1>
<p>Demo · ${rows.length} pages · ${new Date().toISOString()} · <code>${sha}</code></p>
${cards.join('')}</html>`;
}
