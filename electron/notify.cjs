// Varsler (Windows-toasts): all beslutningslogikk ligger her, uten Electron og uten timere.
// main.cjs sender bare det schedule() sier skal sendes. Hendelser er { key, type, game, title, body, expires? }
// der key er stabil (samme hendelse får alltid samme nøkkel), så den bare varsles én gang.
const checklist = require('./checklist.cjs');

const HOUR = 3600e3;
const DAY = 24 * HOUR;
const REMIND_BEFORE = 3 * HOUR; // påminnelse om uavkrysset sjekkliste de siste timene før nullstilling
const WISH_WINDOW = DAY; // "ny banner" varsles bare det første døgnet; "slutter" det siste døgnet
const KEEP_KEYS = 90 * DAY; // hvor lenge en varslet nøkkel huskes
const MAX_KEYS = 500;

const TYPES = ['session', 'reset', 'wish', 'version'];
const TYPE_KEY = { session: 'notifySession', reset: 'notifyReset', wish: 'notifyWish', version: 'notifyVersion' };

const hourOk = (v) => Number.isInteger(v) && v >= 0 && v <= 23;
const bool = (v) => typeof v === 'boolean';
// Innstillingene som hører til varsler (delt med settings.cjs).
const SETTINGS = {
  defaults: { notify: false, notifySession: true, notifyReset: true, notifyWish: true, notifyVersion: true, notifyHold: true, quietHours: true, quietFrom: 23, quietTo: 8 },
  valid: { notify: bool, notifySession: bool, notifyReset: bool, notifyWish: bool, notifyVersion: bool, notifyHold: bool, quietHours: bool, quietFrom: hourOk, quietTo: hourOk },
};

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const validNow = (n) => typeof n === 'number' && Number.isFinite(n);

// Time på døgnet (0-23) hos brukeren. utcOffsetMin gis av kalleren (minutter fra UTC); uten den brukes maskinens tid.
function hourOf(now, utcOffsetMin) {
  if (Number.isFinite(utcOffsetMin)) return new Date(now + utcOffsetMin * 60e3).getUTCHours();
  return new Date(now).getHours();
}

// Stille timer fra "from" til "to" (to er første timen det igjen er lov). Kan gå over midnatt (23-8); from == to gir ingen stille timer.
function inQuiet(hour, from, to) {
  if (!hourOk(from) || !hourOk(to) || from === to) return false;
  return from < to ? hour >= from && hour < to : hour >= from || hour < to;
}

// Hva som skal sendes nå og hva som skal holdes igjen (til spillet er lukket / de stille timene er over).
// state: { settings, playing: [spill-id] | boolean, notified: { nøkkel: tid }, utcOffsetMin? }.
// Avslåtte typer, allerede varslede nøkler, duplikater og utløpte hendelser droppes (de holdes ikke).
function schedule(events, state, now) {
  const out = { send: [], hold: [] };
  if (!Array.isArray(events) || !events.length || !validNow(now)) return out;
  const st = isObj(state) ? state : {};
  const s = { ...SETTINGS.defaults, ...(isObj(st.settings) ? st.settings : {}) };
  if (s.notify !== true) return out;
  const done = isObj(st.notified) ? st.notified : {};
  const playing = Array.isArray(st.playing) ? st.playing.length > 0 : st.playing === true;
  const quiet = s.quietHours === true && inQuiet(hourOf(now, st.utcOffsetMin), s.quietFrom, s.quietTo);
  const hold = quiet || (s.notifyHold !== false && playing);
  const seen = new Set();
  for (const e of events) {
    if (!isObj(e) || typeof e.key !== 'string' || !e.key || !TYPES.includes(e.type) || s[TYPE_KEY[e.type]] !== true) continue;
    if (Object.hasOwn(done, e.key) || seen.has(e.key)) continue;
    if (validNow(e.expires) && now >= e.expires) continue;
    seen.add(e.key);
    (hold ? out.hold : out.send).push(e);
  }
  return out;
}

// Nytt notified-kart etter at hendelser er sendt; gamle nøkler og overskudd fjernes.
function markSent(notified, sent, now) {
  const next = {};
  for (const [k, t] of Object.entries(isObj(notified) ? notified : {})) if (typeof t === 'number' && now - t < KEEP_KEYS) next[k] = t;
  for (const e of sent || []) if (e && typeof e.key === 'string') next[e.key] = now;
  const keys = Object.keys(next).sort((a, b) => next[a] - next[b]);
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_KEYS))) delete next[k];
  return next;
}

// "1h 42m" / "35m" for en øktlengde i ms.
function duration(ms) {
  const m = Math.max(0, Math.round(ms / 60e3));
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}

// Økter som er avsluttet etter "since" (appstart), som økt-sammendrag. Bare ekte økter: demo-økter ligger aldri i lageret.
function sessionEvents(sessions, games, since) {
  const names = Object.fromEntries((games || []).map((g) => [g.id, g.name]));
  return (Array.isArray(sessions) ? sessions : [])
    .filter((x) => isObj(x) && typeof x.game === 'string' && Number.isFinite(x.start) && Number.isFinite(x.end) && x.end > x.start && x.end > since)
    .map((x) => ({ key: `session:${x.game}:${x.start}`, type: 'session', game: x.game, title: `${names[x.game] || x.game} · ${duration(x.end - x.start)}`, body: 'Session saved to your play history.' }));
}

// Daglig nullstilling: uavkryssede daglige oppgaver de siste timene før spilldagen slutter.
function resetEvents(games, checks, now) {
  const out = [];
  for (const g of games || []) {
    const daily = checklist.items(g).filter((i) => i.kind === 'daily');
    if (!daily.length) continue;
    const r = daily[0].reset;
    const end = (checklist.dayNum(now, r) + 1) * DAY + r.hour * HOUR - r.utcOffset * HOUR;
    if (end - now > REMIND_BEFORE) continue;
    const open = daily.filter((i) => !checklist.isDone(i, checks, now));
    if (!open.length) continue;
    out.push({ key: `reset:${g.id}:${checklist.gameDay(now, r)}`, type: 'reset', game: g.id, expires: end, title: `${g.name || g.id} resets soon`, body: `Not done today: ${open.map((i) => i.label).join(', ')}.` });
  }
  return out;
}

// Banner-id-er bruker "hu_tao", ønskelisten "hu-tao"; navn lages av id-en når appen ikke gir et.
const nameOf = (id, names) => (names && names[id.replace(/_/g, '-')]) || id.split(/[_-]/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

// Figurer på ønskelisten på et banner som nettopp startet, eller som slutter innen et døgn.
function wishEvents(gameId, wishlist, banners, now, names = {}) {
  const wished = new Set((Array.isArray(wishlist) ? wishlist : []).filter((x) => typeof x === 'string').map((x) => x.replace(/-/g, '_')));
  const out = [];
  for (const b of Array.isArray(banners) ? banners : []) {
    if (!isObj(b) || !Number.isFinite(b.start) || !Number.isFinite(b.end) || !(b.start <= now && now < b.end)) continue;
    const ids = [...(b.featured || []), ...(b.featuredRare || [])].filter((id) => wished.has(id));
    if (!ids.length) continue;
    const who = ids.map((id) => nameOf(id, names)).join(' & ');
    if (now - b.start < WISH_WINDOW) out.push({ key: `wish:${gameId}:${b.start}:${ids.join(',')}`, type: 'wish', game: gameId, expires: b.end, title: `${who} on a banner now`, body: 'On your wishlist.' });
    else if (b.end - now <= WISH_WINDOW) out.push({ key: `wishend:${gameId}:${b.end}:${ids.join(',')}`, type: 'wish', game: gameId, expires: b.end, title: `${who} banner ends soon`, body: 'On your wishlist.' });
  }
  return out;
}

// Servertiden en patch åpner, ut fra games/<id>.cjs patches.open ("11:00 UTC+8"). null ved ugyldig.
function patchStart(date, open) {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
  const o = /^(\d{1,2}):(\d{2}) UTC([+-]\d{1,2})$/.exec(open || '');
  if (!d || !o) return null;
  return Date.UTC(+d[1], +d[2] - 1, +d[3], +o[1] - +o[3], +o[2]);
}

// Ny versjon: varsles det første døgnet etter at patchen åpner.
function versionEvents(games, now) {
  const out = [];
  for (const g of games || []) {
    for (const [version, date] of (g && g.patches && Array.isArray(g.patches.known) ? g.patches.known : [])) {
      const at = patchStart(date, g.patches.open);
      if (at === null || !(at <= now && now - at < DAY)) continue;
      out.push({ key: `version:${g.id}:${version}`, type: 'version', game: g.id, expires: at + DAY, title: `${g.name || g.id} ${version} is out`, body: 'The new version is live.' });
    }
  }
  return out;
}

module.exports = { TYPES, SETTINGS, hourOf, inQuiet, schedule, markSent, duration, sessionEvents, resetEvents, wishEvents, patchStart, versionEvents };
