import { uiDate } from './labels.js';
import shared from '../electron/stamina.cjs';

// Rene hjelpere for stamina (resin m.m.). Testes i test/stamina.test.mjs.
// Ingen tikkende tid: alt regnes ut fra lest verdi, tidspunkt og "nå" når siden tegnes.

export const { cleanStamina, applyStamina } = shared;

const MIN = 60_000;
const ok = (cfg) => !!cfg && Number.isInteger(cfg.max) && cfg.max > 0 && Number.isFinite(cfg.minutes) && cfg.minutes > 0;
const valid = (value, at, cfg) => ok(cfg) && Number.isFinite(value) && value >= 0 && Number.isFinite(at) && at > 0;

// Beregnet verdi nå: lest verdi pluss hele punkter regenerert siden, aldri over taket.
export function current(value, at, now, cfg) {
  if (!valid(value, at, cfg)) return null;
  if (value >= cfg.max) return hasReserve(cfg) ? value : cfg.max; // M39: over taket vises som skrevet ("320 / 300")
  const gained = Math.floor(Math.max(0, now - at) / (cfg.minutes * MIN));
  return Math.min(cfg.max, value + gained);
}

// Tidspunktet verdien når taket (fast, endres ikke med tiden). Allerede fullt: tidspunktet den ble lest.
export function fullAt(value, at, cfg) {
  if (!valid(value, at, cfg)) return null;
  return at + Math.max(0, cfg.max - value) * cfg.minutes * MIN;
}

// Siden når staminaen har rent over (full og ikke brukt), eller null om den ikke er full ennå.
export function overflowSince(value, at, now, cfg) {
  const t = fullAt(value, at, cfg);
  return t === null || now < t ? null : t;
}

const pad = (n) => String(n).padStart(2, '0');
const hm = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
// Kalenderdager mellom to tidspunkt i lokal tid. Bruker dato-deler (ikke ms / 24t) så sommertid ikke gir feil dag.
export const dayDiff = (t, now) => {
  const a = new Date(t), b = new Date(now);
  return Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())) / 86_400_000);
};

// "21:40" / "Tomorrow 03:12" / "Yesterday 19:20" / "Sat 03:12" i lokal tid. Dagens dag har ingen prefiks når short er true.
export function format(t, now, short = false) {
  if (!Number.isFinite(t)) return '';
  const d = dayDiff(t, now);
  if (d === 0) return short ? hm(t) : `Today ${hm(t)}`;
  if (d === 1) return `Tomorrow ${hm(t)}`;
  if (d === -1) return `Yesterday ${hm(t)}`;
  // Bare ukedag er tvetydig når det er mer enn seks dager til (eller siden): ta med datoen.
  const far = Math.abs(d) > 6;
  return `${uiDate(t, far ? { weekday: 'short', day: 'numeric', month: 'short' } : { weekday: 'short' })} ${hm(t)}`;
}

// Tall på 1 000 og over skrives med tusenskille ("1,960").
export const num = (n) => n.toLocaleString('en-US');

// ---- Reserve (spec 140): en andre pool som fylles først når staminaen er full ----
const posNum = (n) => Number.isFinite(n) && n > 0;
const hasReserve = (cfg) => !!cfg && !!cfg.reserve && typeof cfg.reserve === 'object';
const reserveSet = (entry) => !!entry && Number.isFinite(entry.reserve);

// True når spillet kjenner både tak og minutter per reservepunkt (ikke null).
export function reserveReady(cfg) {
  return hasReserve(cfg) && posNum(cfg.reserve.max) && posNum(cfg.reserve.minutes);
}

// Når reserven begynner å vokse: leste tidspunkt, eller når staminaen blir full hvis det er senere. Null uten reserve eller gyldig verdi.
export function reserveStart(entry, cfg) {
  if (!hasReserve(cfg) || !entry) return null;
  const full = fullAt(entry.value, entry.at, cfg);
  return full === null ? null : Math.max(entry.at, full);
}

// Reserven nå. Null uten lagret reserve eller uten reserve i spillet. Ukjente takter gir lest verdi uendret.
export function reserveNow(entry, now, cfg) {
  if (!hasReserve(cfg) || !reserveSet(entry)) return null;
  if (!reserveReady(cfg)) return entry.reserve;
  const start = reserveStart(entry, cfg);
  if (start === null) return entry.reserve;
  const gained = Math.floor(Math.max(0, now - start) / (cfg.reserve.minutes * MIN));
  return Math.max(entry.reserve, Math.min(cfg.reserve.max, entry.reserve + gained));
}

// Tidspunktet reserven er full hvis ingenting brukes (fast). Null når takter er ukjente eller reserven mangler.
export function reserveFullAt(entry, cfg) {
  if (!reserveReady(cfg) || !reserveSet(entry)) return null;
  const start = reserveStart(entry, cfg);
  if (start === null) return null;
  // Reserve already at the cap when typed: full since the reading time (spec 140), not when stamina fills.
  if (entry.reserve >= cfg.reserve.max) return entry.at;
  return start + (cfg.reserve.max - entry.reserve) * cfg.reserve.minutes * MIN;
}

// Reserve-verdien som tekst: "1,960 / 2,400", "1,960" uten kjent tak, ellers empty ("Not set" / "Unknown").
export const reserveValue = (r, empty) => (!r.set ? empty : r.max === null ? num(r.current) : `${num(r.current)} / ${num(r.max)}`);

// Reserve-blokken: null uten reserve i spillet, ellers { name, set, current, max, pct, full, text }.
// Også uten lagret verdi (entry kan være null), da er set false og teksten tom.
export function reserveSummary(entry, now, cfg) {
  if (!hasReserve(cfg)) return null;
  const { name } = cfg.reserve;
  const max = reserveReady(cfg) ? cfg.reserve.max : null;
  if (!reserveSet(entry)) return { name, set: false, current: null, max, pct: null, full: false, text: '' };
  if (max === null) return { name, set: true, current: entry.reserve, max: null, pct: null, full: false, text: 'Fill time unknown' };
  const cur = reserveNow(entry, now, cfg);
  const at = reserveFullAt(entry, cfg);
  const full = cur >= max;
  return {
    name, set: true, current: cur, max, pct: Math.round((cur / max) * 100), full,
    text: full ? `Reserve full since ${format(at, now)}` : `Reserve full ${format(at, now)} if you spend nothing`,
  };
}

// Raden for ett spill: tall, andel og en fast tekst ("Full at Today 21:40" / "Overflowing since Today 19:20").
// lost: poeng går tapt nå (staminaen over taket og ingen reserve som tar imot). reserve: se reserveSummary.
export function summary(entry, now, cfg) {
  if (!entry || !ok(cfg)) return null;
  const cur = current(entry.value, entry.at, now, cfg);
  if (cur === null) return null;
  const over = overflowSince(entry.value, entry.at, now, cfg);
  const reserve = reserveSummary(entry, now, cfg);
  const absorbed = over !== null && !!reserve && reserve.set && reserve.max !== null && !reserve.full;
  return {
    current: cur,
    max: cfg.max,
    pct: Math.min(100, Math.round((cur / cfg.max) * 100)),
    over: over !== null,
    lost: over !== null && !absorbed,
    reserve,
    text: over !== null ? `${absorbed ? 'Full' : 'Overflowing'} since ${format(over, now)}` : `Full at ${format(fullAt(entry.value, entry.at, cfg), now)}`,
    seen: `Last seen ${format(entry.at, now)}`,
  };
}

// "HH:MM" i dag (lokal tid) som tidspunkt. Ligger klokkeslettet frem i tid, tolkes det som i går.
// Gir null for ugyldig tekst.
export function atFromClock(text, now) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(text ?? '').trim());
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  const d = new Date(now);
  d.setHours(+m[1], +m[2], 0, 0);
  if (d.getTime() > now) d.setDate(d.getDate() - 1);
  return d.getTime();
}

// Skjemaet (verdi + klokkeslett lest + valgfri reserve) som lagringsverdi, eller null hvis ugyldig eller over taket.
// Tom reserve-tekst gir ingen reserve. Spill uten reserve ignorerer feltet.
export function fromForm(valueText, clockText, now, cfg, reserveText = '') {
  const v = String(valueText ?? '').trim();
  if (!/^\d+$/.test(v) || !ok(cfg)) return null;
  const at = atFromClock(clockText, now);
  if (at === null) return null;
  const raw = { value: +v, at };
  if (hasReserve(cfg)) {
    const r = String(reserveText ?? '').trim();
    if (r !== '') {
      if (!/^\d+$/.test(r)) return null;
      raw.reserve = +r;
    }
  }
  return cleanStamina(raw, cfg.max, now, hasReserve(cfg) ? cfg.reserve : null);
}

// Startverdiene i skjemaet. Er raden demo-data (aldri skrevet av brukeren), står feltene tomme: eksempeltall skal aldri
// lagres som egne data uten at brukeren har skrevet dem selv. Egne verdier forhåndsutfylles som før.
export function formDefaults(entry, isDemo, now) {
  const own = !isDemo && !!entry;
  return {
    value: own ? String(entry.value) : '',
    clock: hm(now),
    reserve: own && Number.isFinite(entry.reserve) ? String(entry.reserve) : '',
  };
}

export const clockText = hm;

// While the strip is disabled (Edit layout on) no form may save, and no card shows an open form.
export const canSubmit = (disabled, ok) => !disabled && !!ok;
export const openEdit = (edit, disabled) => (disabled ? null : edit);
