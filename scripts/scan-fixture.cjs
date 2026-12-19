// Makes the text for a scanner fixture from one real screenshot. Run: npx electron scripts/scan-fixture.cjs <gameId> <screenshot.png>
// It crops the layout's regions with rect(), runs binarize and the same tesseract passes the scanner runs, and prints
// { source: 'screenshot', size, head, passes } as JSON on stdout. It writes no file and never copies the image: only the OCR text
// is meant to go into test/fixtures/scan-<gameId>.json, by hand. Keep the screenshot itself out of the repo.
const { app, nativeImage } = require('electron');
const Scan = require('../electron/scan/index.cjs');
const Scanner = require('../electron/scanner.cjs');
const img = require('../electron/scan-image.cjs');

async function main() {
  const [gameId, file] = process.argv.slice(process.argv.findIndex((a) => /scan-fixture\.cjs$/.test(a)) + 1);
  const layout = gameId && Scan.layoutFor(gameId);
  if (!layout || !file) throw new Error(`usage: npx electron scripts/scan-fixture.cjs <${Scan.LIST.join('|')}> <screenshot.png>`);
  const image = nativeImage.createFromPath(file);
  if (image.isEmpty()) throw new Error('could not read that image');
  const { width, height } = image.getSize();
  const frame = { width, height, bgra: image.toBitmap() };
  const ocr = Scanner.tesseract();
  const read = async (region, [mode, psm]) => {
    const r = img.rect(width, height, region);
    const part = Scanner.crop(frame, r);
    const png = nativeImage.createFromBitmap(img.binarize(part, r.width, r.height, mode), { width: r.width, height: r.height }).toPNG();
    return ocr(png, psm);
  };
  const head = await read(layout.regions.head, layout.ocr.head);
  const passes = [];
  for (const pass of layout.ocr.panel) passes.push(await read(layout.regions.panel, pass));
  process.stdout.write(`${JSON.stringify({ source: 'screenshot', size: [width, height], head, passes }, null, 1)}\n`);
}

app.whenReady().then(main).catch((e) => { process.stderr.write(`${e.message}\n`); process.exitCode = 1; }).finally(() => app.exit(process.exitCode || 0));
