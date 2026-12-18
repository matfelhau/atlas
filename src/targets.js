import shared from '../electron/targets.cjs';

// Rene hjelpere for byggemål (target-områder per stat). Testes i test/targets.test.mjs.
// Lagret form: { [charId]: { [stat]: { min?, max? } } } per spill (store.targets[gameId]).

// Stats man kan sette mål for. pct: vises med %.
export const TARGET_STATS = [
  { key: 'er', label: 'Energy Recharge', short: 'ER', pct: true },
  { key: 'cr', label: 'CRIT Rate', short: 'CRIT Rate', pct: true },
  { key: 'cd', label: 'CRIT DMG', short: 'CRIT DMG', pct: true },
  { key: 'atk', label: 'ATK', short: 'ATK', pct: false },
  { key: 'hp', label: 'Max HP', short: 'HP', pct: false },
  { key: 'def', label: 'DEF', short: 'DEF', pct: false },
  { key: 'em', label: 'Elemental Mastery', short: 'EM', pct: false },
];
const num = (v) => typeof v === 'number' && Number.isFinite(v);

// Valideringen er felles med main-prosessen (set-targets): én implementasjon.
export const { cleanTarget, cleanCharTargets, cleanTargets, applyTargets, bound } = shared;

// Brukerens mål vinner hvis karakteren har noen; ellers brukes forslaget. Gir { targets, preset }.
export function mergeTargets(presets, user, charId) {
  const mine = cleanCharTargets(user?.[charId]);
  if (Object.keys(mine).length) return { targets: mine, preset: false };
  const pre = cleanCharTargets(presets?.[charId]);
  return { targets: pre, preset: Object.keys(pre).length > 0 };
}

// Hvor mye som mangler: > 0 = må opp med så mye, < 0 = over taket med så mye, 0 = innenfor.
// Null når verdien eller målet mangler (ikke lest, ingen grenser).
export function gap(current, target) {
  const t = cleanTarget(target);
  if (!t || !num(current)) return null;
  if (t.min != null && current < t.min) return t.min - current;
  if (t.max != null && current > t.max) return t.max - current;
  return 0;
}

// 'met' innenfor, 'under' under minimum, 'over' over maksimum, null uten data.
export function status(current, target) {
  const g = gap(current, target);
  if (g == null) return null;
  return g === 0 ? 'met' : g > 0 ? 'under' : 'over';
}

// Fremdrift 0–1. Under minimum: current / min. Innenfor: 1. Over taket: max / current. Bare max: 1 til taket.
export function progress(current, target) {
  const t = cleanTarget(target);
  const s = status(current, t);
  if (!s) return 0;
  if (s === 'met') return 1;
  const p = s === 'under' ? current / t.min : t.max / current;
  return Math.min(1, Math.max(0, p));
}

const round1 = (n) => Math.round(n * 10) / 10;
const fmt = (n, pct) => (pct ? `${round1(n)}%` : Math.round(n).toLocaleString('en-US'));

// "+18% ER" (mangler) eller "-12% ER" (over taket); tom streng når målet er nådd eller uten data.
export function gapText(statKey, g) {
  const s = TARGET_STATS.find((x) => x.key === statKey);
  if (!s || !num(g) || g === 0) return '';
  return `${g > 0 ? '+' : '-'}${fmt(Math.abs(g), s.pct)} ${s.short}`;
}

// Måltekst: "250–280%", "70%+", "up to 280%".
export function targetText(statKey, target) {
  const s = TARGET_STATS.find((x) => x.key === statKey);
  const t = cleanTarget(target);
  if (!s || !t) return '';
  const f = (n) => fmt(n, s.pct);
  if (t.min != null && t.max != null) return `${f(t.min).replace('%', '')}–${f(t.max)}`;
  return t.min != null ? `${f(t.min)}+` : `up to ${f(t.max)}`;
}

// Rader for visning: én per mål, i fast rekkefølge. stats er build.stats (kan mangle, eller ha null).
export function targetRows(stats, targets) {
  const rows = [];
  for (const s of TARGET_STATS) {
    const t = targets?.[s.key];
    if (!t) continue;
    const raw = stats?.[s.key];
    const current = num(raw) ? raw : null;
    const g = gap(current, t);
    rows.push({ ...s, target: t, current, gap: g, status: status(current, t), progress: progress(current, t), text: gapText(s.key, g) });
  }
  return rows;
}

export const metCount = (rows) => rows.filter((r) => r.status === 'met').length;

// Tekstfelt -> tall eller null. Tillater komma som desimaltegn og tomt felt.
export function parseBound(text) {
  const s = String(text ?? '').trim().replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return bound(n);
}

// Redigering av mål (brukes av Targets i Character.jsx). Skjema: { [stat]: { min: tekst, max: tekst } }.

// Skjema fra gjeldende mål (egne eller forslag), slik at ett endret felt ikke mister resten.
export function editForm(targets) {
  const f = {};
  for (const s of TARGET_STATS) f[s.key] = { min: targets?.[s.key]?.min ?? '', max: targets?.[s.key]?.max ?? '' };
  return f;
}

// Ett tastetrykk: bare skjemaet endres (renset tekst). Ingenting lagres eller valideres før commit.
export function setField(form, key, side, text) {
  return { ...form, [key]: { ...form?.[key], [side]: String(text ?? '').replace(/[^\d.,]/g, '').slice(0, 8) } };
}

// Commit (blur): gjør skjemaet om til mål. En stat med min > max lagres ikke; forrige lagrede verdi beholdes
// (prev), og stats står i errors. Gir { targets, errors }.
export function commitForm(form, prev) {
  const targets = {};
  const errors = {};
  for (const s of TARGET_STATS) {
    const f = form?.[s.key];
    if (!f) continue;
    const min = parseBound(f.min), max = parseBound(f.max);
    if (min != null && max != null && min > max) {
      errors[s.key] = 'Min is above max';
      const old = cleanTarget(prev?.[s.key]);
      if (old) targets[s.key] = old;
      continue;
    }
    const t = cleanTarget({ min, max });
    if (t) targets[s.key] = t;
  }
  return { targets, errors };
}
