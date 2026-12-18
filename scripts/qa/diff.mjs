// Sammenlign to mapper med skjermbilder (før og etter en endring).
//   node scripts/qa/diff.mjs <før> <etter> <ut-mappe> [--report fil.md]
// Lager <ut>/<navn>.png med endringene markert, og en markdown-oppsummering. Feiler aldri på endringer.
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { diffStatus, diffMarkdown } from './lib.mjs';

const [before, after, out] = process.argv.slice(2);
const ri = process.argv.indexOf('--report');
fs.mkdirSync(out, { recursive: true });
const list = (d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.png')) : []);
const names = [...new Set([...list(before), ...list(after)])].sort();
const rows = [];
for (const f of names) {
  const name = f.replace(/\.png$/, '');
  const a = path.join(before, f); const b = path.join(after, f);
  if (!fs.existsSync(a)) { rows.push({ name, diff: 0, total: 0, status: 'new' }); continue; }
  if (!fs.existsSync(b)) { rows.push({ name, diff: 0, total: 0, status: 'removed' }); continue; }
  const A = PNG.sync.read(fs.readFileSync(a)); const B = PNG.sync.read(fs.readFileSync(b));
  if (A.width !== B.width || A.height !== B.height) { rows.push({ name, diff: 1, total: 1, status: 'changed' }); continue; }
  const D = new PNG({ width: A.width, height: A.height });
  const diff = pixelmatch(A.data, B.data, D.data, A.width, A.height, { threshold: 0.1 });
  const status = diffStatus(diff, A.width * A.height);
  rows.push({ name, diff, total: A.width * A.height, status });
  if (status === 'changed') fs.writeFileSync(path.join(out, `${name}.png`), PNG.sync.write(D));
}
const md = diffMarkdown(rows);
console.log(md);
if (ri > 0) fs.writeFileSync(process.argv[ri + 1], md + '\n');
