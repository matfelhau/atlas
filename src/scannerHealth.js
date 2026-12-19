import { uiDate } from './labels.js';
import shared from '../electron/scanlog.cjs';

// Rene hjelpere for Scanner › Health (docs/specs/76.md). Alt kommer fra skannerloggen; ingenting gjettes.
// Testes i test/scanner-health.test.mjs.
export const { read, record, changedFields, screenOf, MAX_ENTRIES } = shared;

const DAY = 24 * 3600 * 1000;
export const ACCURACY_DAYS = 30;
export const MIN_READS = 5;
export const MIN_SIZE = [1280, 720];
export const SCREEN_LABEL = { attributes: 'Attributes', weapon: 'Weapon', artifact: 'Artifact', sets: 'Sets', talents: 'Talents', constellation: 'Constellation', bag: 'Bag', progress: 'Achievements and map', inventory: 'Artifact inventory', rewards: 'Domain rewards' };
export const LAYOUT_WARN = 'Several screens could not be read. Check the in-game UI scale and set the game language to English.';
export const EMPTY_LOG = 'No reads yet. Open a character screen in Genshin while it is running.';
export const NO_TEST = 'Nothing to read. Open a character screen in Genshin.';

const READS = ['saved', 'unchanged', 'unsure', 'failed']; // alt som regnes som en lesing (rettelser er ikke lesinger)
const isRead = (e) => READS.includes(e.status);
const date = (t) => uiDate(t, { day: 'numeric', month: 'short' });

export const SLOW_CHECK = 1500; // ms: en sjekk som tar lengre enn dette merkes
export const YIELDS_TEXT = 'Paused while Atlas is open. Only one app reads the screen at a time.';
// Hvor lang tid siste sjekk av skjermen tok (bilde + lesing). cost: { capture, total } i ms, fra electron/scanner.cjs.
export function costCheck(cost) {
  const ms = (v) => (Number.isFinite(v) && v >= 0 ? Math.round(v) : null);
  const total = ms(cost?.total);
  if (total === null) return { id: 'cost', label: 'Check time', state: 'unknown', text: 'Unknown' };
  const capture = ms(cost.capture);
  return { id: 'cost', label: 'Check time', state: total > SLOW_CHECK ? 'warn' : 'ok', text: `${total} ms${capture === null ? '' : `, screen capture ${capture} ms`}` };
}

// Sjekkene som vises øverst. log: { entries } (nyeste først). ctx: { scannerOn, running, size: [w, h]|null, sizeAt?: ms }.
// state: 'ok' = chip up, 'warn' = chip down, 'unknown' = vanlig chip. Når Genshin ikke kjører beholdes siste kjente verdi med "last seen".
export function checks(log, ctx = {}) {
  const entries = Array.isArray(log?.entries) ? log.entries : [];
  const reads = entries.filter(isRead);
  const seen = (t) => (!ctx.running && t ? `, last seen ${date(t)}` : '');
  const size = Array.isArray(ctx.size) && ctx.size.length === 2 ? ctx.size : null;
  const small = size && (size[0] < MIN_SIZE[0] || size[1] < MIN_SIZE[1]);
  const lastFive = reads.slice(0, 5);
  const good = lastFive.filter((e) => e.status !== 'failed' && e.status !== 'unsure').length;
  const bad = lastFive.filter((e) => e.status === 'failed').length;
  const layout = lastFive.length < 3 ? { state: 'unknown', text: 'Not enough reads yet' }
    : good >= 3 ? { state: 'ok', text: 'Looks right' }
    : bad >= 3 ? { state: 'warn', text: 'May not match', hint: LAYOUT_WARN }
    : { state: 'unknown', text: 'Mixed results' };
  const english = lastFive.some((e) => e.status === 'saved' || e.status === 'unchanged');
  return [
    { id: 'genshin', label: 'Genshin', state: ctx.running ? 'ok' : 'unknown', text: ctx.running ? 'Running' : 'Not running' },
    { id: 'size', label: 'Screen size', state: !size ? 'unknown' : small ? 'warn' : 'ok', text: size ? `${size[0]} × ${size[1]}${seen(ctx.sizeAt)}` : 'Unknown' },
    { id: 'layout', label: 'Layout', ...layout, text: `${layout.text}${layout.state === 'unknown' ? '' : seen(lastFive[0]?.at)}` },
    { id: 'language', label: 'Language', state: english ? 'ok' : 'unknown', text: english ? `English text read${seen(lastFive.find((e) => e.status === 'saved' || e.status === 'unchanged')?.at)}` : 'Unknown' },
    costCheck(ctx.cost),
    ...(ctx.yields ? [{ id: 'yields', label: 'This app', state: 'unknown', text: YIELDS_TEXT }] : []),
  ];
}

// Treffsikkerhet per skjerm de siste 30 dagene: 1 - rettet / lesinger. Under 5 lesinger gir pct: null.
export function accuracy(log, now = Date.now()) {
  const entries = (Array.isArray(log?.entries) ? log.entries : []).filter((e) => e.at > now - ACCURACY_DAYS * DAY && e.at <= now);
  return Object.keys(SCREEN_LABEL).map((screen) => {
    const mine = entries.filter((e) => e.screen === screen);
    const reads = mine.filter(isRead).length;
    const corrected = mine.filter((e) => e.status === 'corrected').length;
    return { screen, reads, corrected, pct: reads < MIN_READS ? null : Math.max(0, Math.round((1 - corrected / reads) * 100)) };
  });
}

// Kan "Test a read" brukes nå? Gir { ok, reason } der reason er verktøytipset når knappen er av.
export function canTest(ctx = {}) {
  if (!ctx.scannerOn) return { ok: false, reason: 'Turn on Read character screens first.' };
  if (!ctx.running) return { ok: false, reason: 'Genshin is not running.' };
  return { ok: true, reason: '' };
}

const FIELD = { level: 'Level', ascension: 'Ascension', cons: 'Constellation', talents: 'Talents', sets: 'Artifact sets', stats: 'Stats',
  'weapon.id': 'Weapon', 'weapon.level': 'Weapon level', 'weapon.refinement': 'Refinement' };
const SLOT = { flower: 'Flower', plume: 'Plume', sands: 'Sands', goblet: 'Goblet', circlet: 'Circlet' };
export const fieldLabel = (f) => FIELD[f] || (String(f).startsWith('relic.') ? SLOT[String(f).slice(6)] || 'Artifact' : String(f));

// Teksten over resultatlisten etter "Test a read".
export function testSummary(res) {
  if (!res || !res.ok) return res?.error || NO_TEST;
  const n = res.fields.length;
  return `Read ${res.screen} for ${res.name || 'a character'}: ${n} ${n === 1 ? 'value' : 'values'}`;
}

// Fast klokkeslett for en lesing, aldri "for 3 minutter siden" som tikker.
export const when = (t) => uiDate(t, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
