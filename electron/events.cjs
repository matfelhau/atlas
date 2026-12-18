// Delt rensing av eventdata (kortet "Event rewards" på Library). Brukes av main.cjs (set-events) og av src/events.js.
// Lagret form per spill: { manual: [{ id, name, end, reward }], claimed: [id], rewards: { id: antall } }.
//   manual   events brukeren la inn selv; end er millisekunder (UTC), reward er premiumvaluta som kan hentes (heltall).
//   claimed  id-er brukeren har hakket av som hentet (gjelder både manuelle og hentede events).
//   rewards  belønning brukeren har lagt inn på et hentet event; kilden har ingen beløp, så de oppdiktes aldri.
const MAX_MANUAL = 50;
const MAX_IDS = 300;
const MAX_NAME = 80;
const MAX_ID = 100;
const MAX_REWARD = 100000;
const ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/;

const isId = (x) => typeof x === 'string' && x.length <= MAX_ID && ID.test(x);
const isReward = (x) => Number.isInteger(x) && x >= 0 && x <= MAX_REWARD;

function cleanEvents(value) {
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
  return { manual, claimed, rewards };
}

// Nytt lagret objekt for alle spill, eller null ved ukjent spill / ikke-objekt (da lagres ingenting).
// Helt tomme data fjerner spillets oppføring; andre spill røres ikke.
function applyEvents(all, gameIds, gameId, value) {
  if (!gameIds.includes(gameId) || !value || typeof value !== 'object' || Array.isArray(value)) return null;
  const next = { ...(all && typeof all === 'object' && !Array.isArray(all) ? all : {}) };
  const clean = cleanEvents(value);
  if (!clean.manual.length && !clean.claimed.length && !Object.keys(clean.rewards).length) delete next[gameId];
  else next[gameId] = clean;
  return next;
}

module.exports = { MAX_MANUAL, MAX_IDS, MAX_NAME, MAX_REWARD, isId, isReward, cleanEvents, applyEvents };
