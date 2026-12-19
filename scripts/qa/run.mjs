// QA-runde mot den bygde appen (kjør `npm run build` først). Bruker Playwright sin Electron-støtte.
//   node scripts/qa/run.mjs [--click] [--smoke] [--first-run] [--perf] [--a11y] [--shots <mappe>] [--report <fil.md>] [--app <mappe>] [--widths 1000,1600]
// Smoke måler også oppsettet (overlapp, kutt, sidelengs rulling) i flere vindusbredder på hver side; --widths none slår det av.
// First-run kjøres to ganger: helt uten data, og med én kort økt per spill (lite data gir andre oppsett enn demo-data).
// Uten valg: alle sjekkene unntatt skjermbilder. Avslutter med kode 1 hvis smoke, first-run eller perf finner noe.
// På Linux uten skjerm: xvfb-run -a node scripts/qa/run.mjs
import { _electron as electron } from 'playwright-core';
import { qaRoot, clickRail } from './navigation.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { routeKey, shotName, nextRoutes, normHash, pageIssues, layoutIssues, sparseData, perfIssues, axeIssues, issuesMarkdown } from './lib.mjs';

const require = createRequire(import.meta.url);
const HERE = qaRoot(import.meta.url);
const argApp = (() => { const i = process.argv.indexOf('--app'); return i > 0 ? path.resolve(process.argv[i + 1]) : null; })();
// --app <mappe>: test en annen bygget utgave (f.eks. main i CI), med disse skriptene.
const ROOT = argApp || HERE;
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const all = !args.some((a) => ['--smoke', '--first-run', '--perf', '--a11y', '--shots'].includes(a));
const want = (k) => all || args.includes(k);
const EXTRA_ROUTES = ['#/home/week', '#/game/genshin/characters/friendship'];
const BASE_WIDTH = 1280;
const WIDTHS = opt('--widths') === 'none' ? [] : (opt('--widths') || '1000,1600').split(',').map(Number).filter((w) => w > 0 && w !== BASE_WIDTH);
const MAX_PAGES = Number(opt('--max')) || 250;
const BUDGET = JSON.parse(fs.readFileSync(path.join(HERE, 'scripts/qa/budget.json'), 'utf8'));

// Ny, tom datamappe per start: som en helt ny bruker.
async function launch({ data } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-qa-'));
  if (data) fs.writeFileSync(path.join(home, 'atlas-data.json'), JSON.stringify(data));
  const t0 = Date.now();
  const app = await electron.launch({
    args: [ROOT, '--no-sandbox', '--user-data-dir=' + home],
    cwd: ROOT,
    env: { ...process.env, XDG_CONFIG_HOME: home, APPDATA: home, ELECTRON_DISABLE_SECURITY_WARNINGS: '1' },
  });
  const page = await app.firstWindow();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.waitForSelector('.rail', { timeout: 30_000 });
  const startupMs = Date.now() - t0;
  await page.setViewportSize({ width: BASE_WIDTH, height: 800 });
  return { app, page, errors, startupMs };
}

async function pageInfo(page) {
  return page.evaluate(() => {
    const main = document.querySelector('main') || document.body;
    return {
      hash: location.hash,
      h1: main.querySelector('h1')?.textContent?.trim() || '',
      text: main.innerText,
      textLength: main.innerText.trim().length,
      crashed: !!document.querySelector('.crashed'),
      overflowX: main.scrollWidth - main.clientWidth,
      // Tekst klemt til en smal søyle (ett ord eller noen bokstaver per linje).
      squeezed: [...main.querySelectorAll('div, p, span')].filter((e) => {
        if (e.children.length || e.textContent.trim().length < 25) return false;
        const r = e.getBoundingClientRect(); const lh = parseFloat(getComputedStyle(e).lineHeight) || 18;
        return r.width > 0 && r.width < 90 && r.height > lh * 4;
      }).slice(0, 3).map((e) => e.textContent.trim().slice(0, 40)),
      ...(() => {
        // Paneler oppå hverandre og innhold som stikker ut av panelet sitt, eller overskrifter og tall som kuttes.
        const shown = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
        const floating = (e) => e.closest('.menu, .popover, .modal, .overlay, [role="dialog"], [role="menu"], [role="tooltip"]');
        const els = [...main.querySelectorAll('.widget')].filter((e) => shown(e) && !floating(e));
        const name = (e) => (e.querySelector('.w-head')?.firstChild?.textContent || e.querySelector('.w-head')?.textContent || e.className).trim().slice(0, 40);
        const panels = els.map((e) => { const r = e.getBoundingClientRect(); return { name: name(e), x: r.x, y: r.y, w: r.width, h: r.height, inside: els.flatMap((p, i) => (p !== e && p.contains(e) ? [i] : [])) }; });
        const clipped = [];
        for (const e of els) {
          const cs = getComputedStyle(e);
          if (cs.overflowX === 'visible' && e.scrollWidth > e.clientWidth + 2) clipped.push({ panel: name(e), by: e.scrollWidth - e.clientWidth });
        }
<<<<<<< HEAD
        for (const e of main.querySelectorAll('.w-head, .w-note, .big, .stat-value, .label, h1, h2, h3')) {
=======
        for (const e of main.querySelectorAll('.w-head, .w-note, .big, .stat-value, .label, .stat .chip, h1, h2, h3')) {
>>>>>>> origin/main
          if (!shown(e) || floating(e) || e.closest('.cards, .card')) continue;
          if (getComputedStyle(e).overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1) clipped.push({ text: e.textContent.trim().slice(0, 40) });
        }
        return { panels, clipped: clipped.slice(0, 8) };
      })(),
      brokenImages: [...document.querySelectorAll('img')].filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map((i) => i.getAttribute('src')),
      links: [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')),
    };
  });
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

// Samme side i andre vindusbredder: bare oppsettet måles (overlapp, kutt, klemt tekst, sidelengs rulling).
async function widthIssues(page, hash, found) {
  const out = [];
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    out.push(...layoutIssues(hash, await pageInfo(page), width, [...found, ...out]));
  }
  if (WIDTHS.length) await page.setViewportSize({ width: BASE_WIDTH, height: 800 });
  return out;
}

async function crawl({ page, errors }, { shots, widths } = {}) {
  const seen = new Set(); const queued = new Set(['home']); const queue = ['#/']; const issues = []; const visited = [];
  while (queue.length && visited.length < MAX_PAGES) {
    const hash = queue.shift(); seen.add(routeKey(hash));
    errors.length = 0;
    await go(page, hash);
    const info = await pageInfo(page);
    const here = pageIssues(hash, { ...info, errors: [...errors] });
    issues.push(...here);
    visited.push(hash);
    if (shots) await page.screenshot({ path: path.join(shots, `${shotName(hash)}.png`) });
    if (shots && hash === '#/') await busyShot(page, shots);
    if (widths) issues.push(...await widthIssues(page, hash, here));
    queue.push(...nextRoutes(info.links, seen, queued));
    // Sider som nås med en knapp, ikke en lenke (crawleren følger bare lenker).
    if (hash === '#/') queue.push(...nextRoutes(EXTRA_ROUTES, seen, queued));
  }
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

const shots = opt('--shots');
if (shots) fs.mkdirSync(shots, { recursive: true });

if (want('--smoke') || want('--perf') || want('--a11y') || shots) {
  // Første start: standardinnstillinger (demo-data på).
  const s = await launch();
  if (want('--perf')) {
    const metrics = await s.app.evaluate(({ app }) => app.getAppMetrics());
    const memoryMB = metrics.reduce((n, m) => n + (m.memory?.workingSetSize || 0), 0) / 1024;
    const m = { startupMs: s.startupMs, memoryMB };
    console.log(`perf: start ${s.startupMs} ms, memory ${Math.round(memoryMB)} MB`);
    section(`Startup and memory (start ${s.startupMs} ms, memory ${Math.round(memoryMB)} MB)`, perfIssues(m, BUDGET), true);
  }
  if (want('--smoke') || shots) {
    if (args.includes('--click')) await clickRail(s.page);
    const { issues, visited } = await crawl(s, { shots, widths: want('--smoke') });
    if (want('--smoke')) section(`Smoke test with demo data (${visited.length} pages, ${[BASE_WIDTH, ...WIDTHS].join(', ')} px wide)`, [...issues, ...await logged(s.page)], true);
  }
  if (want('--a11y')) section('Accessibility (contrast and keyboard, report only)', await a11y(s.page), false);
  await s.app.close();
}

if (want('--first-run')) {
  // Helt ny bruker uten data: demo av, alle sider skal vise en tom tilstand, ikke feil.
  const s = await launch();
  await s.page.evaluate(() => window.atlas.setSetting('demo', false));
  await s.page.waitForTimeout(500);
  if (args.includes('--click')) await clickRail(s.page);
  const { issues, visited } = await crawl(s);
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
