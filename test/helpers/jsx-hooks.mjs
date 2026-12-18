// Node-loader for render-tester: gjør .jsx om til vanlig JS med Vite sin oxc-transform, og lar CSS og bilder bli tomme moduler.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

let transform;
export async function load(url, context, next) {
  if (url.endsWith('.jsx')) {
    transform ||= (await import('vite')).transformWithOxc;
    const file = fileURLToPath(url);
    const out = await transform(await readFile(file, 'utf8'), file, { lang: 'jsx', jsx: { runtime: 'automatic' } });
    return { format: 'module', source: out.code, shortCircuit: true };
  }
  if (/\.(css|png|jpe?g|svg|webp)$/.test(url)) return { format: 'module', source: 'export default "";', shortCircuit: true };
  return next(url, context);
}
