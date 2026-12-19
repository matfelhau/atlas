// Delt rensing av eventdata (kortet "Event rewards" på Library). Brukes av main.cjs (set-events) og av src/events.js.
// Lagret form per spill: { manual: [{ id, name, end, reward }], claimed: [id], rewards: { id: antall } }.
//   manual   events brukeren la inn selv; end er millisekunder (UTC), reward er premiumvaluta som kan hentes (heltall).
//   claimed  id-er brukeren har hakket av som hentet (gjelder både manuelle og hentede events).
//   rewards  belønning brukeren har lagt inn på et hentet event; kilden har ingen beløp, så de oppdiktes aldri.
//   deadlines  frister brukeren har lagt inn per event (idé 136): { [id]: { name, end, claim?, shop?, left?: 'yes' | 'no' }}.
//              Mangler et felt, er det ukjent og gjettes aldri ut fra end. name og end følger med slik at et hentet event
//              (som kilden slipper tre dager etter slutt) overlever til siste frist.
const MAX_MANUAL = 50;
const MAX_IDS = 300;
const MAX_NAME = 80;
const MAX_ID = 100;
const MAX_REWARD = 100000;
const DAY = 86_400_000;
const KEEP_DAYS = 30; // frister som er over for mer enn 30 dager siden, fjernes
const LEFT = ['yes', 'no'];
const ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/;

const isId = (x) => typeof x === 'string' && x.length <= MAX_ID && ID.test(x);
const isReward = (x) => Number.isInteger(x) && x >= 0 && x <= MAX_REWARD;

const isTime = (x) => Number.isFinite(x) && x > 0;

// Én lagret frist renset, eller null (uten navn/slutt, uten noen frist/valuta, eller siste frist er over for mer enn 30 dager siden).
function cleanDeadline(d, now = Date.now()) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  const name = typeof d.name === 'string' ? d.name.trim().slice(0, MAX_NAME) : '';
  if (!name || !isTime(d.end)) return null;
  const out = { name, end: Math.round(d.end) };
  if (isTime(d.claim)) out.claim = Math.round(d.claim);
  if (isTime(d.shop)) out.shop = Math.round(d.shop);
  if (LEFT.includes(d.left)) out.left = d.left;
  if (out.claim === undefined && out.shop === undefined && out.left === undefined) return null;
  if (Math.max(out.end, out.claim ?? 0, out.shop ?? 0) < now - KEEP_DAYS * DAY) return null;
  return out;
}

function cleanEvents(value, now = Date.now()) {
  const v = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const seen = new Set();
  const manual = [];
  for (const e of Array.isArray(v.manual) ? v.manual : []) {
    if (!e || typeof e !== 'object' || !isId(e.id) || seen.has(e.id)) continue;
    const name = typeof e.name === 'string' ? e.name.trim().slice(0, MAX_NAME) : '';
    if (!name || !Number.isFinite(e.end) || e.end <= 0 || !isReward(e.reward)) continue;
    seen.add(e.id);
    manual.push({ id: e.id, name, end: Math.round(e.end), reward: e.reward });
    if (manual.length >= MAX_MANUAL) break;
  }
  const claimed = [...new Set(Array.isArray(v.claimed) ? v.claimed.filter(isId) : [])].slice(-MAX_IDS);
  const rewards = {};
  const src = v.rewards && typeof v.rewards === 'object' && !Array.isArray(v.rewards) ? v.rewards : {};
  for (const id of Object.keys(src).slice(0, MAX_IDS)) if (isId(id) && isReward(src[id])) rewards[id] = src[id];
  const deadlines = {};
  const dl = v.deadlines && typeof v.deadlines === 'object' && !Array.isArray(v.deadlines) ? v.deadlines : {};
  for (const id of Object.keys(dl)) {
    if (Object.keys(deadlines).length >= MAX_IDS) break;
    const c = isId(id) ? cleanDeadline(dl[id], now) : null;
    if (c) deadlines[id] = c;
  }
  return { manual, claimed, rewards, deadlines };
}

// Nytt lagret objekt for alle spill, eller null ved ukjent spill / ikke-objekt (da lagres ingenting).
// Helt tomme data fjerner spillets oppføring; andre spill røres ikke.
function applyEvents(all, gameIds, gameId, value, now = Date.now()) {
  if (!gameIds.includes(gameId) || !value || typeof value !== 'object' || Array.isArray(value)) return null;
  const next = { ...(all && typeof all === 'object' && !Array.isArray(all) ? all : {}) };
  const clean = cleanEvents(value, now);
  if (!clean.manual.length && !clean.claimed.length && !Object.keys(clean.rewards).length && !Object.keys(clean.deadlines).length) delete next[gameId];
  else next[gameId] = clean;
  return next;
}

module.exports = { MAX_MANUAL, MAX_IDS, MAX_NAME, MAX_REWARD, isId, isReward, cleanDeadline, cleanEvents, applyEvents };
