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
  if (value >= cfg.max) return cfg.max;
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

// Raden for ett spill: tall, andel og en fast tekst ("Full at Today 21:40" / "Overflowing since Today 19:20").
export function summary(entry, now, cfg) {
  if (!entry || !ok(cfg)) return null;
  const cur = current(entry.value, entry.at, now, cfg);
  if (cur === null) return null;
  const over = overflowSince(entry.value, entry.at, now, cfg);
  return {
    current: cur,
    max: cfg.max,
    pct: Math.round((cur / cfg.max) * 100),
    over: over !== null,
    text: over !== null ? `Overflowing since ${format(over, now)}` : `Full at ${format(fullAt(entry.value, entry.at, cfg), now)}`,
    seen: `Seen ${format(entry.at, now)}`,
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

// Skjemaet (verdi + klokkeslett lest) som lagringsverdi, eller null hvis ugyldig eller over taket.
export function fromForm(valueText, clockText, now, cfg) {
  const v = String(valueText ?? '').trim();
  if (!/^\d+$/.test(v) || !ok(cfg)) return null;
  const at = atFromClock(clockText, now);
  if (at === null) return null;
  return cleanStamina({ value: +v, at }, cfg.max, now);
}

export const clockText = hm;
