const { localDay, restSet } = require('./breaks.cjs');
const REST_TYPES = ['reset', 'stamina', 'check', 'cooldown', 'checkin'];
// Varsler (Windows-toasts): all beslutningslogikk ligger her, uten Electron og uten timere.
// main.cjs sender bare det schedule() sier skal sendes. Hendelser er { key, type, game, title, body, expires? }
// der key er stabil (samme hendelse får alltid samme nøkkel), så den bare varsles én gang.
const checklist = require('./checklist.cjs');

const HOUR = 3600e3;
const DAY = 24 * HOUR;
const CHECKIN_BEFORE = 6 * HOUR; // daily check-in: reminder in the last hours before the check-in day ends (spec 129)
const REMIND_BEFORE = 3 * HOUR; // påminnelse om uavkrysset sjekkliste de siste timene før nullstilling
const WISH_WINDOW = DAY; // "ny banner" varsles bare det første døgnet; "slutter" det siste døgnet
const KEEP_KEYS = 90 * DAY; // hvor lenge en varslet nøkkel huskes
const MAX_KEYS = 500;

// Typer med data i dag. Bell = den lille innboksen i Atlas, Windows = popup utenfor appen.
const TYPES = ['session', 'reset', 'wish', 'version', 'events', 'stamina', 'scan', 'check', 'cooldown', 'checkin'];
// Raden per type i Settings › Notifications. available: false = ingen datakilde ennå (raden vises avslått, ingenting oppdiktes).
const TYPE_INFO = [
  { id: 'scan', label: 'Scanner reads', text: 'A build or talents were read', available: true },
  { id: 'check', label: 'Values to check', text: 'The scanner was unsure about a number', available: true },
  { id: 'reset', label: 'Resets', text: 'Daily reminder if checklist items are open', available: true },
  { id: 'checkin', label: 'Daily check-in', text: "Today's check-in is not marked and the day ends soon", available: true },
  { id: 'cooldown', label: 'Cooldowns', text: 'Something you started is ready again', available: true },
  { id: 'wish', label: 'Banners', text: 'A banner starts or one on your wishlist ends', available: true },
  { id: 'version', label: 'Patch updates', text: 'A new version is out', available: true },
  { id: 'events', label: 'Events ending', text: 'An event with unclaimed rewards ends soon', available: true },
  { id: 'stamina', label: 'Stamina full', text: 'The stamina you entered has reached its cap', available: true },
  { id: 'session', label: 'Session summary', text: 'When a game closes: how long you played', available: true },
];
const CHANNELS = ['bell', 'windows'];
const DEFAULT_PREF = { bell: true, windows: true };
const STAMINA_PREF = { bell: true, windows: false }; // også for scan: bell på, Windows-popup av
const QUIET_TYPES = ['stamina', 'scan', 'check', 'cooldown', 'checkin'];

const hourOk = (v) => Number.isInteger(v) && v >= 0 && v <= 23;
const bool = (v) => typeof v === 'boolean';
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

const defaultTypes = () => Object.fromEntries(TYPES.map((t) => [t, { ...(QUIET_TYPES.includes(t) ? STAMINA_PREF : DEFAULT_PREF) }]));
// Alle typer med begge kanaler som boolean, ingen ukjente typer.
const typesOk = (v) => isObj(v) && Object.keys(v).every((k) => TYPES.includes(k)) && TYPES.every((t) => isObj(v[t]) && CHANNELS.every((c) => bool(v[t][c])) && Object.keys(v[t]).length === CHANNELS.length);
// Dempede spill: { spill-id: true }. Et spill som ikke er dempet har ingen oppføring.
const muteOk = (v) => isObj(v) && Object.keys(v).length <= 50 && Object.entries(v).every(([k, x]) => k.length > 0 && k.length <= 60 && x === true);

// Innstillingene som hører til varsler (delt med settings.cjs og rendereren).
//   notify       hovedbryter for Windows-popups (av til brukeren slår på); Bell trenger den ikke
//   notifyTypes  per type { bell, windows }
//   notifyGroup  flere popups samtidig blir én
//   notifyMute   dempede spill (ingen Bell, ingen popup)
const SETTINGS = {
  defaults: { notify: false, notifyTypes: defaultTypes(), notifyGroup: true, notifyMute: {}, notifyHold: true, quietHours: true, quietFrom: 23, quietTo: 8 },
  valid: { notify: bool, notifyTypes: typesOk, notifyGroup: bool, notifyMute: muteOk, notifyHold: bool, quietHours: bool, quietFrom: hourOk, quietTo: hourOk },
};

// Gamle nøkler (notifySession, notifyReset, notifyWish, notifyVersion) før Bell/Windows ble delt per type.
// Av betydde "ingen varsel", så begge kanaler slås av; på betyr begge på. Nye nøkler vinner hvis de finnes.
const OLD_KEYS = { session: 'notifySession', reset: 'notifyReset', wish: 'notifyWish', version: 'notifyVersion' };
function migrate(saved) {
  const s = isObj(saved) ? saved : {};
  // Lagrede typer fra før en ny type kom (scan) beholder valgene sine og får standarden for den nye.
  if (isObj(s.notifyTypes) && TYPES.some((t) => !Object.hasOwn(s.notifyTypes, t) && Object.hasOwn(defaultTypes(), t))
    && Object.keys(s.notifyTypes).every((k) => TYPES.includes(k)) && Object.entries(s.notifyTypes).every(([k, v]) => isObj(v) && CHANNELS.every((c) => bool(v[c])) && Object.keys(v).length === CHANNELS.length)) {
    return { ...s, notifyTypes: { ...defaultTypes(), ...s.notifyTypes } };
  }
  if (Object.hasOwn(s, 'notifyTypes') || !Object.values(OLD_KEYS).some((k) => bool(s[k]))) return s;
  const types = defaultTypes();
  for (const [t, k] of Object.entries(OLD_KEYS)) if (s[k] === false) types[t] = { bell: false, windows: false };
  return { ...s, notifyTypes: types };
}

// Én type sine kanaler, med standard for det som mangler (gamle eller delvis lagrede data).
// Typer uten datakilde ennå (TYPE_INFO available: false) er alltid av.
function pref(settings, type) {
  const base = defaultTypes()[type];
  if (!base) return { bell: false, windows: false };
  const v = isObj(settings) && isObj(settings.notifyTypes) ? settings.notifyTypes[type] : null;
  return { bell: isObj(v) && bool(v.bell) ? v.bell : base.bell, windows: isObj(v) && bool(v.windows) ? v.windows : base.windows };
}

// Ny notifyTypes med én bryter endret. null ved ukjent type/kanal/verdi.
function withType(types, type, channel, value) {
  if (!TYPES.includes(type) || !CHANNELS.includes(channel) || !bool(value)) return null;
  const all = defaultTypes();
  for (const t of TYPES) all[t] = pref({ notifyTypes: types }, t);
  all[type] = { ...all[type], [channel]: value };
  return all;
}

// Ny notifyMute med ett spill dempet eller ikke. null ved ugyldig input.
function withMute(mute, game, muted) {
  if (typeof game !== 'string' || !game || !bool(muted)) return null;
  const next = { ...(isObj(mute) ? mute : {}) };
  if (muted) next[game] = true;
  else delete next[game];
  return next;
}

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

// Én felles popup for flere: "3 new notifications" med de første titlene.
function groupToast(list) {
  const shown = list.slice(0, 3).map((e) => e.title);
  const more = list.length - shown.length;
  return { key: `group:${list.map((e) => e.key).join('|')}`.slice(0, 200), type: 'group', title: `${list.length} new notifications`, body: shown.join('\n') + (more > 0 ? `\n+${more} more` : '') };
}

// Hva som går til Bell (innboksen) og til Windows (popup), og hva som holdes.
// state: { settings, playing: [spill-id] | boolean, notified: { nøkkel: tid }, utcOffsetMin? }.
// Resultat:
//   bell   { sent, held }  hendelser til innboksen; held = Windows-popupen venter (spillet kjører / stille timer)
//   send   hendelser som vises som Windows-popup nå      toasts  det som faktisk vises (én gruppert hvis notifyGroup)
//   hold   hendelser der popupen venter                  done    hendelser som er ferdig behandlet (markSent)
// Stille timer og "hold while playing" gjelder bare Windows. Dempede spill, avslåtte typer (begge kanaler av),
// allerede varslede nøkler, duplikater og utløpte hendelser droppes (de holdes ikke).
function schedule(events, state, now) {
  const out = { send: [], hold: [], toasts: [], bell: { sent: [], held: [] }, done: [] };
  if (!Array.isArray(events) || !events.length || !validNow(now)) return out;
  const st = isObj(state) ? state : {};
  const s = { ...SETTINGS.defaults, ...(isObj(st.settings) ? st.settings : {}) };
  const done = isObj(st.notified) ? st.notified : {};
  const muted = isObj(s.notifyMute) ? s.notifyMute : {};
  const playing = Array.isArray(st.playing) ? st.playing.length > 0 : st.playing === true;
  const quiet = s.quietHours === true && inQuiet(hourOf(now, st.utcOffsetMin), s.quietFrom, s.quietTo);
  const hold = quiet || (s.notifyHold !== false && playing);
  const seen = new Set();
  const resting = new Map();
  const eventDay = at => Number.isFinite(st.utcOffsetMin)
    ? new Date(at + st.utcOffsetMin * 60000).toISOString().slice(0,10)
    : localDay(at);
  const today = eventDay(now);
  for (const e of events) {
    if (!isObj(e) || typeof e.key !== 'string' || !e.key || !TYPES.includes(e.type)) continue;
    if (typeof e.game === 'string' && muted[e.game] === true) continue;
    if (st.breaks && REST_TYPES.includes(e.type)) {
      if (!resting.has(e.game)) resting.set(e.game, restSet(st.breaks, e.game));
      const days = resting.get(e.game);
      // Reminders may be regenerated or released from hold after midnight.
      if (days.has(today) || (validNow(e.at) && days.has(eventDay(e.at)))) continue;
    }
    if (Object.hasOwn(done, e.key) || seen.has(e.key)) continue;
    if (validNow(e.expires) && now >= e.expires) continue;
    const p = pref(s, e.type);
    const windows = s.notify === true && p.windows;
    if (!p.bell && !windows) continue;
    seen.add(e.key);
    const held = windows && hold;
    if (windows) (held ? out.hold : out.send).push(e);
    if (p.bell) (held ? out.bell.held : out.bell.sent).push(e);
    if (!held) out.done.push(e);
  }
  out.toasts = s.notifyGroup !== false && out.send.length > 1 ? [groupToast(out.send)] : out.send;
  return out;
}

// Nytt notified-kart etter at hendelser er behandlet (schedule().done); gamle nøkler og overskudd fjernes.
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
    out.push({ key: `reset:${g.id}:${checklist.gameDay(now, r)}`, type: 'reset', game: g.id, at: end - REMIND_BEFORE, expires: end, title: `${g.name || g.id} resets soon`, body: `Not done today: ${open.map((i) => i.label).join(', ')}.` });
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

// Livestream (spec 104): ett varsel det siste døgnet før en bekreftet stream. Uten bekreftet klokkeslett (at og confirmed) varsles ingenting.
// Typen er den eksisterende "version" (bjella viser den under Versions, se electron/notifygroups.cjs).
function livestreamEvents(games, now) {
  const out = [];
  for (const g of games || []) {
    for (const k of (g && g.livestream && Array.isArray(g.livestream.known) ? g.livestream.known : [])) {
      if (!k || k.confirmed !== true) continue;
      const at = patchStart(k.date, k.at);
      if (at === null || !(at - DAY <= now && now < at)) continue;
      const when = new Date(at);
      const hh = String(when.getHours()).padStart(2, '0') + ':' + String(when.getMinutes()).padStart(2, '0');
      out.push({ key: `livestream:${g.id}:${k.version}`, type: 'version', game: g.id, expires: at, title: `${g.name || g.id} ${k.version} livestream today`, body: `Starts ${hh} your time.` });
    }
  }
  return out;
}

// Events fra den hentede listen og brukerens egne, uten de som er avhaket som hentet. Samme rensing som kortet "Event rewards".
function eventList(feed, user) {
  const v = require('./events.cjs').cleanEvents(user);
  const claimed = new Set(v.claimed);
  const seen = new Set();
  const out = [];
  for (const e of [...(Array.isArray(feed) ? feed : []), ...v.manual]) {
    if (!isObj(e) || typeof e.id !== 'string' || !e.id || seen.has(e.id) || claimed.has(e.id)) continue;
    const name = typeof e.name === 'string' ? e.name.trim() : '';
    if (!name || !Number.isFinite(e.end) || e.end <= 0) continue;
    seen.add(e.id);
    out.push({ id: e.id, name, end: e.end });
  }
  return out;
}

// Event som slutter det neste døgnet (list fra eventList). Nøkkelen har sluttiden, så en endret sluttid varsles på nytt.
function eventEndEvents(gameId, list, now) {
  const out = [];
  for (const e of Array.isArray(list) ? list : []) {
    if (!isObj(e) || typeof e.id !== 'string' || !e.id || typeof e.name !== 'string' || !Number.isFinite(e.end)) continue;
    if (!(now < e.end && e.end - now <= DAY)) continue;
    out.push({ key: `eventend:${gameId}:${e.id}:${e.end}`, type: 'events', game: gameId, expires: e.end, title: `${e.name} ends soon`, body: 'Unclaimed rewards may be left.' });
  }
  return out;
}

// Stamina (resin m.m.) har nådd taket, ut fra siste verdi du la inn. Varsles i et døgn etter at den ble full.
// Var den full da den ble lest, er det ingen ny hendelse.
function staminaEvents(games, stamina, now) {
  const Stamina = require('./stamina.cjs');
  const out = [];
  for (const g of games || []) {
    const cfg = g && g.stamina;
    const e = cfg && isObj(stamina) ? Stamina.cleanStamina(stamina[g.id], cfg.max, now) : null;
    if (!e || e.value >= cfg.max || !(cfg.minutes > 0)) continue;
    const full = e.at + (cfg.max - e.value) * cfg.minutes * 60e3;
    if (!(full <= now && now - full < DAY)) continue;
    out.push({ key: `stamina:${g.id}:${full}`, type: 'stamina', game: g.id, at: full, expires: full + DAY, title: `${cfg.name} is full`, body: `${cfg.max} / ${cfg.max}, from the value you entered.` });
  }
  return out;
}

// Cooldowns (spec 126): én hendelse per timer når den er klar, i et døgn. Nøkkelen har readyAt, så en ny start varsles på nytt.
// Bare lagrede avlesninger (aldri demo). Hentet ("Collected", readyAt null) gir ingen hendelse.
function cooldownEvents(games, cooldowns, now) {
  const Cooldowns = require('./cooldowns.cjs');
  if (!validNow(now)) return [];
  const all = Cooldowns.read(cooldowns, games, now);
  const out = [];
  for (const g of games || []) {
    for (const c of Cooldowns.flat(g, all[g?.id])) {
      const e = c.entry;
      const suffix = all[g.id][c.id].list ? ':' + e.at : '';
      if (!e || e.readyAt === null || !(e.readyAt <= now && now - e.readyAt < DAY)) continue;
      const d = new Date(e.at);
      const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      out.push({ key: `cooldown:${g.id}:${c.id}:${e.readyAt}${suffix}`, type: 'cooldown', game: g.id, at: e.readyAt, expires: e.readyAt + DAY, href: `#/game/${g.id}/today`, title: `${c.name} is ready`, body: `From what you confirmed ${hhmm}. You may already have collected it.` });
    }
  }
  return out;
}

// Daily check-in (spec 129): one event per game with a check-in when the user has marked at least one day before, today is not
// marked and the check-in day ends within CHECKIN_BEFORE. Never for people who have never marked a day.
function checkinEvents(games, checkin, now) {
  const Checkin = require('./checkin.cjs');
  if (!validNow(now)) return [];
  const all = Checkin.read(checkin, games, now);
  const out = [];
  for (const g of games || []) {
    const c = g && g.checkin;
    const e = c && all[g.id];
    if (!e) continue;
    const day = checklist.gameDay(now, c.reset);
    const end = (checklist.dayNum(now, c.reset) + 1) * DAY + c.reset.hour * HOUR - c.reset.utcOffset * HOUR;
    if (e.days.includes(day) || end - now > CHECKIN_BEFORE) continue;
    const d = new Date(end);
    const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    out.push({ key: `checkin:${g.id}:${day}`, type: 'checkin', game: g.id, at: end - CHECKIN_BEFORE, expires: end, href: '#/', title: `${g.short || g.name || g.id} check-in not marked`, body: `The day ends ${hhmm}. Open the check-in from Home.` });
  }
  return out;
}

// Skanneren: én hendelse per karakter per lokal dag når en lesing lagret noe nytt (status saved med endrede verdier),
// bare for lesinger de siste 24 timene så en gammel logg ikke fyller klokka første gang. names: { karakter-id: navn }.
const SCAN_LABEL = { level: 'Level', ascension: 'Ascension', stats: 'Stats', weapon: 'Weapon', artifact: 'Artifact', sets: 'Artifact sets', talents: 'Talents', constellation: 'Constellations' };
function scanEvents(scanlog, names, now) {
  const ScanLog = require('./scanlog.cjs');
  if (!validNow(now)) return [];
  const byKey = new Map();
  for (const e of ScanLog.forGame(ScanLog.read(scanlog, now), 'genshin').entries) { // these events name Genshin characters
    if (e.status !== 'saved' || e.changed < 1 || !e.char || now - e.at > DAY || e.at > now) continue;
    const d = new Date(e.at);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const key = `scan:${e.char}:${day}`;
    const cur = byKey.get(key) || { key, char: e.char, at: e.at, labels: [] };
    cur.at = Math.max(cur.at, e.at);
    for (const f of e.fields) {
      const screen = ScanLog.screenOf(f);
      const field = f.startsWith('stat.') ? 'stats' : f;
      const label = SCAN_LABEL[screen === 'attributes' ? field : screen];
      if (label && !cur.labels.includes(label)) cur.labels.push(label);
    }
    byKey.set(key, cur);
  }
  return [...byKey.values()].sort((a, b) => b.at - a.at).map((c) => ({
    key: c.key, type: 'scan', game: 'genshin', expires: c.at + DAY, href: '#/game/genshin/scanner/activity',
    title: `${(names && names[c.char]) || c.char} updated`, body: `${c.labels.length ? c.labels.join(', ') : 'Values'} saved`,
  }));
}

// Idé 74: en hendelse per usikker verdi (åpen sak i review), de siste 24 timene. Nøkkelen er stabil per karakter, felt og lest tekst.
function checkEvents(review, names, now) {
  const Review = require('./review.cjs');
  if (!validNow(now)) return [];
  return Review.read(review).items.filter((i) => now - i.at <= DAY && i.at <= now).map((i) => ({
    key: `check:${i.char}:${i.field}:${i.raw}`, type: 'check', game: 'genshin', at: i.at, expires: i.at + DAY, href: '#/game/genshin/scanner/review',
    title: `Check ${(names && names[i.char]) || i.char}'s ${Review.fieldName(i.field)}`, body: `Read as \u201c${i.raw}\u201d`,
  }));
}

// Idé 77: en konflikt (du la inn en verdi, skanneren leste en annen) gir én hendelse av typen check. Ikke for låste felt, og bare
// når skanningen er fra de siste 24 timene. records: { karakter-id: { level, cons, talents, updated, lastRead, manual } }.
function conflictEvents(records, names, now) {
  const Review = require('./review.cjs');
  const ValueHist = require('./valuehist.cjs');
  if (!validNow(now) || !isObj(records)) return [];
  const text = (v) => (Array.isArray(v) ? v.join(' / ') : String(v));
  const out = [];
  for (const [char, rec] of Object.entries(records)) {
    const readAt = ValueHist.readTime(rec);
    if (readAt === null || now - readAt > DAY) continue;
    for (const c of ValueHist.conflicts(rec)) {
      out.push({
        key: `conflict:${char}:${c.field}:${text(c.scanned)}`, type: 'check', game: 'genshin', at: readAt, expires: readAt + DAY, href: '#/game/genshin/scanner/review',
        title: `Check ${(names && names[char]) || char}'s ${Review.fieldName(c.field)}`, body: `You set ${text(c.mine)}, the scanner read ${text(c.scanned)}`,
      });
    }
  }
  return out;
}

module.exports = { REST_TYPES, checkinEvents, CHECKIN_BEFORE, cooldownEvents, conflictEvents, checkEvents, scanEvents, TYPES, TYPE_INFO, CHANNELS, SETTINGS, migrate, pref, withType, withMute, hourOf, inQuiet, schedule, markSent, duration, sessionEvents, resetEvents, wishEvents, patchStart, versionEvents, livestreamEvents, eventList, eventEndEvents, staminaEvents };
