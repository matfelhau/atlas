import shared from '../electron/daily-read.cjs';
import { clock, dayKey } from './time.js';
import { uiDate } from './labels.js';
import scanConf from '../electron/scan-confidence.cjs';

// Rene hjelpere for Today-widgetene og Home-linjen til daglige kommisjoner og Battle Pass (docs/specs/101.md).
// Testes i test/daily-read-view.test.mjs.
export const { cleanDaily, fresh, allDone } = shared;

// entry: lagret lesing for ett spill ({ commissions, pass, held }), reset: spillets nullstilling.
// state: 'fresh' (lest i dag), 'old' (lest en tidligere spilldag) eller 'none'. left bare for fresh.
export function commissionsView(entry, reset, now) {
  const r = entry?.commissions || null;
  const held = entry?.held?.commissions || null;
  if (!r) return { state: 'none', done: null, total: null, left: null, at: null, conf: null, held };
  const isFresh = fresh(r, 'commissions', reset, now).commissions;
  return { state: isFresh ? 'fresh' : 'old', done: r.done, total: r.total, left: isFresh ? r.total - r.done : null, at: r.at, conf: r.conf, held };
}

// state: 'read' eller 'none'. Nivået utløper aldri; ukenumrene teller bare i uka de ble lest (weekFresh).
export function passView(entry, reset, now) {
  const r = entry?.pass || null;
  const held = entry?.held?.pass || null;
  if (!r) return { state: 'none', level: null, xp: null, xpMax: null, week: null, weekMax: null, weekFresh: false, at: null, conf: null, held };
  const { level, xp, xpMax, week, weekMax, at, conf } = r;
  return { state: 'read', level, xp, xpMax, week, weekMax, weekFresh: fresh(r, 'pass', reset, now).week, at, conf, held };
}

// 85 og opp er high, 70 til 84 medium, under 70 (UNSURE) low; ingen sikkerhet er unrated.
export const confLevel = (conf) => (!Number.isFinite(conf) ? 'unrated' : conf >= 85 ? 'high' : conf >= scanConf.UNSURE ? 'medium' : 'low');
export const CONF_LABEL = { high: 'High', medium: 'Medium', low: 'Low', unrated: 'Not rated' };

// "Read today 09:58" eller "Read 17 Dec 09:58" (lokal tid). "today" betyr spilldagen (nullstillingen reset), ikke kalenderdagen:
// en lesing fra før nullstillingen kalles aldri "today". Uten gyldig reset brukes kalenderdagen.
export function readText(at, now, reset) {
  if (!Number.isFinite(at)) return '';
  const sameDay = reset ? fresh({ at }, 'commissions', reset, now).commissions : dayKey(at) === dayKey(now);
  const day = sameDay ? 'today' : uiDate(at, { day: 'numeric', month: 'short' });
  return `Read ${day} ${clock(at)}`;
}

// Delen i Home-statuslinjen: "{navn} {done}/{total}" bare mens en lesing fra spilldagen står under total.
export function homePart(game, entry, now) {
  const d = game?.daily?.commissions;
  if (!d) return null;
  const v = commissionsView(entry, game.checklist?.reset, now);
  return v.state === 'fresh' && v.done < v.total ? { text: `${d.name} ${v.done}/${v.total}` } : null;
}
