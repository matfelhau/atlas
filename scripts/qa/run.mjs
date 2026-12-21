// QA-runde mot den bygde appen (kjør `npm run build` først). Bruker Playwright sin Electron-støtte.
//   node scripts/qa/run.mjs [--click] [--smoke] [--first-run] [--perf] [--a11y] [--shots <mappe>] [--report <fil.md>] [--app <mappe>] [--widths 1000,1600]
// Smoke måler også oppsettet (overlapp, kutt, sidelengs rulling) i flere vindusbredder på hver side; --widths none slår det av.
// First-run kjøres to ganger: helt uten data, og med én kort økt per spill (lite data gir andre oppsett enn demo-data).
// Uten valg: alle sjekkene unntatt skjermbilder. Avslutter med kode 1 hvis smoke, first-run eller perf finner noe.
// På Linux uten skjerm: xvfb-run -a node scripts/qa/run.mjs
import { _electron as electron } from 'playwright-core';
import { readPage } from './page-info.mjs';
import { capture, gallery, openGallery } from './gallery.mjs';
import { qaRoot, clickRail, checkSelectionAcrossResize, checkHallOfFameResize } from './navigation.mjs';
import { checkCollection } from './collection.mjs';
import { checkTodayFocus, profile as todayProfile } from './today-focus.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { routeKey, shotName, nextRoutes, normHash, pageIssues, layoutIssues, sparseData, perfIssues, startupTime, STARTUP_TRIES, axeIssues, issuesMarkdown } from './lib.mjs';

const require = createRequire(import.meta.url);
const HERE = qaRoot(import.meta.url);
const argApp = (() => { const i = process.argv.indexOf('--app'); return i > 0 ? path.resolve(process.argv[i + 1]) : null; })();
// --app <mappe>: test en annen bygget utgave (f.eks. main i CI), med disse skriptene.
const ROOT = argApp || HERE;
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const all = !args.some((a) => ['--smoke', '--first-run', '--perf', '--a11y', '--shots', '--gallery'].includes(a));
const want = (k) => all || args.includes(k);
const EXTRA_ROUTES = ['#/home/week', '#/game/genshin/characters/friendship'];
const BASE_WIDTH = 1280;
const WIDTHS = opt('--widths') === 'none' ? [] : (opt('--widths') || '1000,1600').split(',').map(Number).filter((w) => w > 0 && w !== BASE_WIDTH);
const MAX_PAGES = Number(opt('--max')) || 250;
const BUDGET = JSON.parse(fs.readFileSync(path.join(HERE, 'scripts/qa/budget.json'), 'utf8'));

// Ny, tom datamappe per start: som en helt ny bruker.
const homes = []; const apps = [];
// Kaster en sjekk: lukk Electron-vinduene vi startet før vi avslutter med feil, så ingen prosess blir hengende i CI (#480).
process.on('uncaughtException', async (e) => { console.error(e); await Promise.allSettled(apps.map((a) => a.close())); process.exit(1); });
// Rydd opp datamappene fra denne kjøringen når prosessen avsluttes, også etter en feil (#480).
process.on('exit', () => { for (const dir of homes) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); });

async function launch({ data, demoHome = false } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-qa-'));
  homes.push(home);
  if (data) fs.writeFileSync(path.join(home, 'atlas-data.json'), JSON.stringify(data));
  const t0 = Date.now();
  const app = await electron.launch({
    args: [ROOT, '--no-sandbox', '--user-data-dir=' + home],
    cwd: ROOT,
    env: { ...process.env, XDG_CONFIG_HOME: home, APPDATA: home, ELECTRON_DISABLE_SECURITY_WARNINGS: '1' },
  });
  apps.push(app);
  const page = await app.firstWindow();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.waitForSelector('.rail', { timeout: 30_000 });
  const startupMs = Date.now() - t0;
  await page.setViewportSize({ width: BASE_WIDTH, height: 800 });
  return { app, page, errors, startupMs, demoHome };
}

const go = async (page, hash) => {
  await page.evaluate((h) => { location.hash = h; }, hash);
  await page.waitForTimeout(400);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
};

// Besøk alle sidene appen lenker til (én per sidetype), samle funn og valgfritt skjermbilder.
// Busy day (spec 144): switch it on, take the shot and switch it off again.
async function busyShot(page, dir) {
  const toggle = page.locator('.busy-switch .toggle');
  if (!await toggle.count()) return;
  await toggle.click();
  await page.waitForSelector('.busy-day', { timeout: 5000 }).catch(() => {});
  await page.screenshot({ path: path.join(dir, 'home_busy.png') });
  await toggle.click();
}

// Home in the smallest window (spec 220): stamina strip and the first urgent row stay on screen.
async function smallShot(page, dir) {
  await page.setViewportSize({ width: 860, height: 560 });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.screenshot({ path: path.join(dir, 'home_860x560.png') });
  await page.setViewportSize({ width: BASE_WIDTH, height: 800 });
}

// Spec 214: with every widget of one column hidden, the other column spans the full width (side empty, then main empty).
async function oneColumnCheck(page, hash) {
  const out = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await go(page, hash);
  for (const [empty, keep] of [['side', 'main'], ['main', 'side']]) {
    await page.locator('.head-actions').getByRole('button', { name: 'Edit layout', exact: true }).click();
    for (let n = 0; n < 30; n++) {
      const hide = page.locator(`.home-col.${empty} .hw-bar button[aria-label^="Hide"]`).first();
      if (!await hide.count()) break;
      await hide.click();
    }
    await page.locator('.head-actions').getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForTimeout(300);
    const m = await page.evaluate((k) => {
      const box = document.querySelector('.home-cols'); const col = document.querySelector(`.home-col.${k}`);
      return box && col ? { one: box.classList.contains('one'), box: box.getBoundingClientRect().width, col: col.getBoundingClientRect().width } : null;
    }, keep);
    if (!m || !m.one || Math.abs(m.box - m.col) > 1) out.push({ kind: 'one-column', hash, detail: `${empty} column empty: ${keep} column is ${m?.col}px of ${m?.box}px (one=${m?.one})` });
    await page.locator('.head-actions').getByRole('button', { name: 'Edit layout', exact: true }).click();
    await page.locator('.head-actions').getByRole('button', { name: 'Reset to default', exact: true }).click();
    await page.locator('.head-actions').getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForTimeout(300);
  }
  await page.setViewportSize({ width: BASE_WIDTH, height: 800 });
  return out;
}

// Samme side i andre vindusbredder: bare oppsettet måles (overlapp, kutt, klemt tekst, sidelengs rulling).
async function widthIssues(page, hash, found) {
  const out = [];
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    out.push(...layoutIssues(hash, await page.evaluate(readPage), width, [...found, ...out]));
  }
  if (WIDTHS.length) await page.setViewportSize({ width: BASE_WIDTH, height: 800 });
  return out;
}

// Spec 218: the pinned card can be below the fold in the regular Home shot.
async function checkSlimPins(page, shots) {
  const card = page.locator('.home-cols [data-id="pins"] > .widget.slim');
  if (!await card.isVisible()) {
    // The comparison build in --app may predate slim cards.
    if (argApp && !want('--smoke')) return [];
    return [{ kind: 'slim-pins', hash: '#/', detail: 'Expected a visible slim Pinned characters card in demo data' }];
  }
  if (shots) {
    const main = page.locator('main.main');
    const top = await main.evaluate(el => el.scrollTop);
    try {
      await card.screenshot({ path: path.join(shots, 'home_pins_slim.png') });
    } finally {
      await main.evaluate((el, y) => { el.scrollTop = y; }, top);
    }
  }
  return [];
}

// Spec 241: closed menu sections are not in the page. Open them, read their links and close them again.
async function menuLinks(page) {
  const closed = page.locator('.ws-menu:not(.ws-pick) .ws-label button[aria-expanded="false"]');
  const n = await closed.count();
  if (!n) return [];
  const labels = await closed.evaluateAll((l) => l.map((b) => b.getAttribute('aria-controls')));
  for (const id of labels) await page.locator(`button[aria-controls="${id}"]`).click();
  const links = await page.evaluate(() => [...document.querySelectorAll('.ws-menu a')].map((a) => a.getAttribute('href')));
  for (const id of labels) await page.locator(`button[aria-controls="${id}"]`).click();
  return links;
}

async function crawl({ page, errors, demoHome }, { shots, widths, archive } = {}) {
  const seen = new Set(); const queued = new Set(['home']); const queue = ['#/']; const issues = []; const visited = [];
  while (queue.length && visited.length < MAX_PAGES) {
    const hash = queue.shift(); seen.add(routeKey(hash));
    errors.length = 0;
    await go(page, hash);
    const info = await page.evaluate(readPage);
    const here = pageIssues(hash, { ...info, errors: [...errors] });
    issues.push(...here);
    visited.push(hash);
    if (archive) archive.rows.push(await capture(page, archive.dir, hash, archive));
    if (shots) await page.screenshot({ path: path.join(shots, `${shotName(hash)}.png`) });
    if (demoHome && hash === '#/') section('Pinned characters in demo Home', await checkSlimPins(page, shots), true);
    if (shots && hash === '#/') { await smallShot(page, shots); await busyShot(page, shots); }
    if (widths) issues.push(...await widthIssues(page, hash, here));
    if (widths && hash === '#/') issues.push(...await oneColumnCheck(page, hash));
    queue.push(...nextRoutes([...info.links, ...await menuLinks(page)], seen, queued));
    // Sider som nås med en knapp, ikke en lenke (crawleren følger bare lenker).
    if (hash === '#/') queue.push(...nextRoutes(EXTRA_ROUTES, seen, queued));
  }
  if (archive && queue.length) throw Error('Gallery reached the page limit');
  return { issues, visited };
}

// Ting som ble logget i appens egen feillogg (electron/errorlog.cjs) under runden.
const logged = async (page) => (await page.evaluate(() => window.atlas.errors?.() || [])).map((e) => ({ kind: 'error-log', hash: e.where, detail: `${e.kind}: ${e.message}${e.count > 1 ? ` (x${e.count})` : ''}` }));

async function a11y(page) {
  const out = [];
  // Appens CSP stopper <script>-tagger; evaluate via DevTools-protokollen gjør det ikke.
  await page.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8') + ';0');
  for (const hash of ['#/', '#/game/genshin', '#/game/genshin/characters', '#/settings']) {
    await go(page, hash);
    const r = await page.evaluate(() => window.axe.run(document.querySelector('.app') || document, { runOnly: ['color-contrast', 'button-name', 'link-name', 'image-alt', 'label'], resultTypes: ['violations'] }));
    out.push(...axeIssues(hash, r.violations));
  }
  // Tastatur: Tab skal flytte fokus til noe synlig, med synlig fokusmarkering.
  await go(page, '#/');
  await page.evaluate(() => document.activeElement?.blur());
  const stops = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    stops.push(await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
      return { tag: el.tagName, label: el.getAttribute('title') || el.getAttribute('aria-label') || el.textContent.trim().slice(0, 30), visible: r.width > 0 && r.height > 0, ring: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 || cs.boxShadow !== 'none' };
    }));
  }
  const real = stops.filter(Boolean);
  if (!real.length) out.push({ hash: '#/', kind: 'keyboard', detail: 'Tab does not reach anything' });
  const noRing = real.filter((s) => s.visible && !s.ring);
  if (noRing.length) out.push({ hash: '#/', kind: 'keyboard', detail: `No visible focus ring on ${noRing.length} of ${real.length} Tab stops, e.g. ${noRing.slice(0, 3).map((s) => `${s.tag} "${s.label}"`).join(', ')}` });
  return out;
}

const sections = []; let failed = false;
const section = (title, issues, blocking) => { sections.push(issuesMarkdown(title, issues)); if (blocking && issues.length) failed = true; console.log(`${title}: ${issues.length} problem(s)`); for (const i of issues) console.log(`  ${i.kind} ${i.hash || ''} ${i.detail}`); };

const galleryDir = opt('--gallery');
if (galleryDir) {
  const archive = openGallery(galleryDir, ROOT, process.env.GITHUB_SHA);
  fs.mkdirSync(galleryDir, { recursive: true });
  const demo = await launch();
  try {
    const { issues } = await crawl(demo, { archive });
    section('Gallery', [...issues, ...await logged(demo.page)], true);
    fs.writeFileSync(path.join(galleryDir, 'index.html'), gallery(archive.rows, process.env.GITHUB_SHA));
    fs.writeFileSync(path.join(galleryDir, 'images.json'), JSON.stringify(archive.images));
  } finally {
    await demo.app.close();
  }
}

const shots = opt('--shots');
if (shots) fs.mkdirSync(shots, { recursive: true });

if (want('--smoke') || want('--perf') || want('--a11y') || shots) {
  // Første start: standardinnstillinger (demo-data på).
  const s = await launch({ demoHome: true });
  if (want('--perf')) {
    const metrics = await s.app.evaluate(({ app }) => app.getAppMetrics());
    const memoryMB = metrics.reduce((n, m) => n + (m.memory?.workingSetSize || 0), 0) / 1024;
    // En treg CI-maskin kan gi én treg start. Over budsjett: mål tre ganger i alt, medianen teller.
    const starts = [s.startupMs];
    if (s.startupMs > BUDGET.startupMs) while (starts.length < STARTUP_TRIES) { const again = await launch(); starts.push(again.startupMs); await again.app.close(); }
    s.startupMs = startupTime(starts);
    if (starts.length > 1) console.log(`perf: startup measured ${starts.length} times: ${starts.join(', ')} ms, median ${s.startupMs} ms`);
    const m = { startupMs: s.startupMs, memoryMB };
    console.log(`perf: start ${s.startupMs} ms, memory ${Math.round(memoryMB)} MB`);
    section(`Startup and memory (start ${s.startupMs} ms, memory ${Math.round(memoryMB)} MB)`, perfIssues(m, BUDGET), true);
  }
  if (want('--smoke') || shots) {
    if (args.includes('--click')) await clickRail(s.page);
    if (want('--smoke')) section('Menu selection across resize', await checkSelectionAcrossResize(s.page), true);
    if (want('--smoke')) section('Hall of fame across resize', await checkHallOfFameResize(s.page, go), true);
    const { issues, visited } = await crawl(s, { shots, widths: want('--smoke') });
    if (want('--smoke')) section('Collection editor at 900 and 1280 px', await checkCollection(s.page, go, shots), true);
    if (want('--smoke')) section(`Smoke test with demo data (${visited.length} pages, ${[BASE_WIDTH, ...WIDTHS].join(', ')} px wide)`, [...issues, ...await logged(s.page)], true);
  }
  if (want('--a11y')) section('Accessibility (contrast and keyboard, report only)', await a11y(s.page), false);
  await s.app.close();
}

if (want('--smoke')) {
  const s = await launch({ data: todayProfile });
  try {
    section('Today keyboard focus across resize', [...await checkTodayFocus(s.page), ...await logged(s.page)], true);
  } finally {
    await s.app.close();
  }
}

if (want('--first-run')) {
  // Helt ny bruker uten data: demo av, alle sider skal vise en tom tilstand, ikke feil.
  const s = await launch();
  await s.page.evaluate(() => window.atlas.setSetting('demo', false));
  await s.page.waitForTimeout(500);
  if (args.includes('--click')) await clickRail(s.page);
  const { issues, visited } = await crawl(s);
  // Petit Planet › Collections is the page the empty look (spec 224) is judged on.
  if (shots) { await go(s.page, '#/game/petit-planet/collections'); await s.page.screenshot({ path: path.join(shots, 'petit-planet_collections_no-data.png') }); }
  section(`First run without data (${visited.length} pages)`, [...issues, ...await logged(s.page)], true);
  await s.app.close();
  // Nesten ny bruker: én kort økt per spill. Korte tall og tomme lister gir andre bredder enn demo-data.
  const few = await launch({ data: sparseData(Date.now()) });
  const r = await crawl(few, { widths: true });
  section(`Almost no data, one short session per game (${r.visited.length} pages)`, [...r.issues, ...await logged(few.page)], true);
  await few.app.close();
}

const report = opt('--report');
if (report) fs.writeFileSync(report, sections.join('\n\n') + '\n');
process.exit(failed ? 1 : 0);
