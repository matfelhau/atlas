// Ren logikk for QA-skriptene (scripts/qa/run.mjs, diff.mjs). Testes i test/qa.test.mjs.
// Ingen Electron eller Playwright her, bare data inn og funn ut.

// Ruter med id-er (karakter, codex-oppføring, måned, år) teller som samme side: bare den første besøkes.
// "#/game/genshin/characters/albedo/talents" -> "game/genshin/characters/*/talents". Visninger (pulls/luck) beholdes.
export const ITEM_TABS = ['characters', 'codex'];
// Egne visninger under en item-fane (ikke id-er): f.eks. #/game/genshin/characters/scan-status (idé 75, 119)
// og sidemeny-visningene i CHARACTER_VIEWS (roster, patch-changes …), så nye visninger ikke tar plassen til characters/*.
import { CHARACTER_VIEWS } from '../../src/workspace.js';
export const ITEM_VIEWS = [...new Set(['scan-status', 'friendship', ...CHARACTER_VIEWS])];
export function routeKey(hash) {
  const parts = String(hash || '').replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'game' && parts.length >= 4 && ITEM_TABS.includes(parts[2]) && !ITEM_VIEWS.includes(parts[3])) parts[3] = '*';
  return parts.map((p) => (/^\d[\d-]*$/.test(p) ? '#' : p)).join('/') || 'home';
}

// Filnavn for et skjermbilde av en rute: stabilt mellom versjoner.
export const shotName = (hash) => routeKey(hash).replace(/[^a-z0-9#*-]+/gi, '_').replace(/\*/g, 'x').replace(/#/g, 'n');

// Normaliser lenker: "#" og "#/" er Home, ingen skråstrek til slutt.
export const normHash = (h) => { const s = String(h || '').replace(/\/+$/, ''); return !s || s === '#' ? '#/' : s; };

// Neste ruter å besøke fra lenkene på en side: bare interne, ingen tray, ingen duplikater av samme side.
export function nextRoutes(links, seenKeys, queuedKeys = new Set()) {
  const out = [];
  for (const l of links) {
    const h = normHash(l);
    if (!h.startsWith('#/') || h.startsWith('#/tray')) continue;
    const k = routeKey(h);
    if (seenKeys.has(k) || queuedKeys.has(k)) continue;
    queuedKeys.add(k);
    out.push(h);
  }
  return out;
}

// Konsollfeil som ikke er appens feil: nettverk av i CI/sandbox, Chromium-støy.
const NOISE = [/net::ERR_/, /Failed to load resource/, /Electron Security Warning/, /DevTools/];
export const isNoise = (text) => NOISE.some((r) => r.test(String(text)));

// Routes of the pages in BIG_UNKNOWN_TODO (src/design.js), skipped by the big-unknown check until PR 2 and PR 3 of spec 224 convert them.
// Delete this list together with BIG_UNKNOWN_TODO.
export const BIG_UNKNOWN_ROUTES = /^(home|journal|settings)(\/|$)|(^|\/)(savings|odds|spending|patch-changes|livestream|endgame|rolls|recap|home-journal|first30)(\/|$)|^game\/[^/]+\/journal\/plan|^records\/played|^game\/[^/]+\/(exploration|gear\/artifacts)(\/|$)/;
export const bigUnknownTodo = (hash) => BIG_UNKNOWN_ROUTES.test(routeKey(hash));

// Spec 219: an event reward row is at most 48 px high.
export const EVENT_ROW_MAX_PX = 48;

const BAD_TEXT = /\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date/g;

// Funn på én side. info kommer fra pageInfo() i run.mjs. Hvert funn: { hash, kind, detail }.
//   requested  ruten vi ba om; info.hash er der vi havnet
//   info: { hash, h1, textLength, text, crashed, overflowX, squeezed, panels, clipped, brokenImages, errors }
//   panels  se overlaps(); clipped: [{ panel, by }] innhold som stikker ut av et panel, eller [{ text }] kuttet overskrift/tall
export function pageIssues(requested, info) {
  const out = [];
  const add = (kind, detail) => out.push({ hash: requested, kind, detail });
  if (info.crashed) add('crash', 'The page showed "Something went wrong"');
  else if ((info.textLength || 0) < 20) add('blank', 'The page is (almost) empty');
  const bad = [...new Set(String(info.text || '').match(BAD_TEXT) || [])];
  if (bad.length) add('bad-text', `Shows ${bad.join(', ')}`);
  if ((info.bigUnknown || []).length && !bigUnknownTodo(requested)) add('big-unknown', `Large Unknown in a stat: "${info.bigUnknown[0]}"`);
  for (const t of info.squeezed || []) add('squeezed', `Text squeezed into a narrow column: "${t}"`);
  if (info.overflowX > 1) add('overflow', `Scrolls sideways by ${Math.round(info.overflowX)}px`);
  for (const [a, b] of overlaps(info.panels || [])) add('overlap', `Panel "${a.name}" and panel "${b.name}" lie on top of each other`);
  for (const c of info.clipped || []) add('clipped', c.panel ? `Content sticks out of panel "${c.panel}" by ${Math.round(c.by)}px` : `Text is cut off: "${c.text}"`);
  const tall = (info.eventRows || []).filter((h) => h > EVENT_ROW_MAX_PX);
  if (tall.length) add('tall-row', `${tall.length} event row(s) are taller than ${EVENT_ROW_MAX_PX}px (tallest ${Math.max(...tall)}px)`);
  for (const src of info.brokenImages || []) if (!/^https?:/.test(src)) add('image', `Broken image ${src}`);
  for (const e of info.errors || []) if (!isNoise(e)) add('error', e);
  const asked = normHash(requested);
  if (asked !== '#/' && !asked.startsWith('#/home') && normHash(info.hash) !== asked && info.h1 === 'Home' && normHash(info.hash) === '#/') add('dead-link', `${asked} ends on Home`);
  return out;
}

// Oppsettsfunn i en annen vindusbredde enn standard. Bare funn som handler om plass, og ikke de som alt er meldt for siden.
// En side som krasjer eller blir tom i denne bredden kan ikke måles: det meldes også (crash/blank), ellers ville den passert.
export const LAYOUT_KINDS = ['crash', 'blank', 'squeezed', 'overflow', 'overlap', 'clipped', 'tall-row'];
export function layoutIssues(requested, info, width, known = []) {
  const seen = new Set(known.map((i) => `${i.kind} ${String(i.detail).replace(/ \(at \d+ px wide\)$/, '').replace(/by \d+px/, '')}`));
  const out = [];
  for (const i of pageIssues(requested, { ...info, hash: requested, text: '', brokenImages: [], errors: [] })) {
    if (!LAYOUT_KINDS.includes(i.kind)) continue;
    const key = `${i.kind} ${i.detail.replace(/by \d+px/, '')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...i, detail: `${i.detail} (at ${width} px wide)` });
  }
  return out;
}

// Data for en nesten ny bruker: demo av og én økt på fire minutter i går for hvert spill.
export const SPARSE_GAMES = ['genshin', 'hsr', 'zzz', 'nte', 'petit-planet'];
export function sparseData(now) {
  const start = now - 24 * 3600_000;
  return { sessions: SPARSE_GAMES.map((game, i) => ({ game, start: start + i * 600_000, end: start + i * 600_000 + 240_000 })), settings: { demo: false } };
}

// Paneler (.widget) som ligger oppå hverandre. panels: [{ name, x, y, w, h, inside: [indekser til panelene det ligger i] }].
// Et panel inni et annet teller ikke; berøring og kanter på 2 px eller mindre teller ikke (kantutjevning, skygger).
export const OVERLAP_PX = 2;
export function overlaps(panels) {
  const out = [];
  for (let i = 0; i < panels.length; i++) for (let j = i + 1; j < panels.length; j++) {
    const a = panels[i]; const b = panels[j];
    if ((a.inside || []).includes(j) || (b.inside || []).includes(i)) continue;
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (w > OVERLAP_PX && h > OVERLAP_PX) out.push([a, b]);
  }
  return out;
}

// Oppstart over budsjett måles STARTUP_TRIES ganger i alt, og medianen av de gyldige målingene teller:
// én treg uteligger på en treg CI-maskin tåles, to trege av tre feiler.
export const STARTUP_TRIES = 3;
export function startupTime(times) {
  const ok = (times || []).filter((t) => Number.isFinite(t) && t > 0).sort((a, b) => a - b);
  if (!ok.length) return NaN;
  const mid = Math.floor(ok.length / 2);
  return ok.length % 2 ? ok[mid] : (ok[mid - 1] + ok[mid]) / 2;
}

// Ytelse mot budsjett. metrics: { startupMs, memoryMB }. budget: samme nøkler (maks).
export function perfIssues(metrics, budget) {
  const out = [];
  for (const [k, max] of Object.entries(budget || {})) {
    const v = metrics?.[k];
    if (!Number.isFinite(v)) out.push({ kind: 'perf', detail: `${k} was not measured` });
    else if (v > max) out.push({ kind: 'perf', detail: `${k} ${Math.round(v)} is over the budget of ${max}` });
  }
  return out;
}

// axe-core-resultater -> korte funn (bare regelnavn, antall og første elementer).
export function axeIssues(hash, violations) {
  return (violations || []).map((v) => ({ hash, kind: 'a11y', detail: `${v.id} (${v.nodes?.length || 0}): ${v.help}${v.nodes?.[0]?.target ? ` e.g. ${v.nodes[0].target.join(' ')}` : ''}` }));
}

// Skjermbildesammenligning. rows: [{ name, diff, total, status: 'same'|'changed'|'new'|'removed' }]
// diff = antall ulike piksler. Endret = over terskel (andel), så kantutjevning ikke teller.
export const CHANGED = 0.002;
export function diffStatus(diff, total) {
  return total > 0 && diff / total > CHANGED ? 'changed' : 'same';
}

export function diffMarkdown(rows) {
  const by = (s) => rows.filter((r) => r.status === s);
  const changed = by('changed'); const added = by('new'); const removed = by('removed');
  if (!changed.length && !added.length && !removed.length) return `### Screenshots\nNo visible changes on ${rows.length} pages.`;
  const lines = [`### Screenshots\n${changed.length} changed, ${added.length} new, ${removed.length} removed (of ${rows.length}). Images are in the \`qa-screenshots\` artifact.`, '', '| Page | Change |', '|---|---|'];
  for (const r of changed) lines.push(`| ${r.name} | ${(100 * r.diff / r.total).toFixed(1)}% of pixels |`);
  for (const r of added) lines.push(`| ${r.name} | new page |`);
  for (const r of removed) lines.push(`| ${r.name} | removed |`);
  return lines.join('\n');
}

// Samlet rapport som markdown (jobboppsummering i CI og docs/QA.md-runder).
export function issuesMarkdown(title, issues) {
  if (!issues.length) return `### ${title}\nNo problems found.`;
  return [`### ${title}`, `${issues.length} problem${issues.length === 1 ? '' : 's'}:`, '', ...issues.map((i) => `- **${i.kind}** ${i.hash ? `\`${i.hash}\` ` : ''}${i.detail}`)].join('\n');
}
