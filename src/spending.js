// Ren logikk for Spending-fanen: kjøplogg, nøkkeltall, budsjett og diagrammer. Penger er heltall i minste enhet.
// Testes i test/spending.test.mjs. Validering er delt med main (electron/spending.cjs).
import shared from '../electron/spending.cjs';
import pulls from '../electron/pulls.cjs';
export const { TYPES, MAX_LOG, MAX_AMOUNT, cleanEntry, cleanSpending, applySpending } = shared;

export const TYPE_LABEL = { pass: 'Monthly pass', 'battle-pass': 'Battle pass', 'top-up': 'Top-up', bundle: 'Bundle', other: 'Other' };
export const SYMBOL = { NOK: 'kr', SEK: 'kr', DKK: 'kr', EUR: '€', USD: '$', GBP: '£' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (i) => MONTHS[i];

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

// "59", "59.5" og "59,50" gir minste enhet. Alt annet (tom, tekst, negativ, 0, over to desimaler) gir null.
export function parseAmount(text) {
  const m = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(String(text ?? '').trim());
  if (!m) return null;
  const minor = Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0') || 0);
  return minor >= 1 && minor <= MAX_AMOUNT ? minor : null;
}

// Beløp som tekst i inputfeltet ved redigering: 5900 gir "59", 5950 gir "59.50".
export const amountText = (minor) => (minor % 100 ? (minor / 100).toFixed(2) : String(minor / 100));

// 5900 NOK gir "kr 59", 5950 gir "kr 59.50". Valutategn foran tallet; ukjent valuta faller tilbake til kode.
export function money(minor, currency = 'NOK') {
  const sym = SYMBOL[currency] ?? currency;
  const n = minor % 100 ? (minor / 100).toFixed(2) : String(minor / 100);
  return sym.length > 1 ? `${sym} ${n}` : `${sym}${n}`;
}

// Toppen på månedsdiagrammet: neste 1, 2, 2.5, 5 eller 10 ganger en tierpotens over største sum (i hele enheter, minst 100).
export function niceTop(minor) {
  const units = Math.max(100, Math.ceil(minor / 100));
  const pow = 10 ** Math.floor(Math.log10(units));
  const step = [1, 2, 2.5, 5, 10].find((k) => k * pow >= units);
  return step * pow * 100;
}
// Kort aksetall uten valutategn: 50000 gir "500", 250000 gir "2.5k".
export const axisLabel = (minor) => { const u = minor / 100; return u >= 1000 ? `${+(u / 1000).toFixed(1)}k` : String(+u.toFixed(2)); };

// 'YYYY-MM' fra en datostreng (YYYY-MM-DD) eller fra et tidspunkt (lokal måned). Datostrenger flyttes aldri av tidssone.
export const monthKey = (date) => (typeof date === 'string' ? date.slice(0, 7) : dayKey(date).slice(0, 7));

const logOf = (value) => (Array.isArray(value?.log) ? value.log : []);
const sum = (list) => list.reduce((a, e) => a + e.amount, 0);

// De n siste månedene (denne og n-1 før), eldst først. Tomme måneder er med med 0.
export function monthTotals(log, now, n = 12) {
  const base = new Date(now);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
    const key = monthKey(d.getTime());
    out.push({
      key, from: d.getTime(), tick: MONTHS[d.getMonth()].slice(0, 3), title: `${MONTHS[d.getMonth()]} ${d.getFullYear()}`,
      total: sum((log || []).filter((e) => monthKey(e.date) === key)), now: i === 0,
    });
  }
  return out;
}

// Nøkkeltall. versions = versionsFrom(game, now). version er null uten patchdato.
// perPull: bare kjøp der spilleren har skrevet inn antall pulls; minor = penger, pulls = antall, purchases = kjøp.
export function kpis(log, versions, now) {
  const list = log || [];
  const months = monthTotals(list, now);
  const cur = (versions || []).find((v) => v.now) || null;
  let version = null;
  if (cur) {
    const from = dayKey(cur.start);
    const to = cur.end == null ? null : dayKey(cur.end);
    version = sum(list.filter((e) => e.date >= from && (to === null || e.date < to)));
  }
  const withPulls = list.filter((e) => Number.isInteger(e.pulls) && e.pulls > 0);
  return {
    month: months[months.length - 1].total,
    version,
    year: months.reduce((a, m) => a + m.total, 0),
    perPull: withPulls.length ? { minor: sum(withPulls), pulls: withPulls.reduce((a, e) => a + e.pulls, 0), purchases: withPulls.length } : null,
  };
}
// Pris per pull i minste enhet, avrundet.
export const perPullMinor = (p) => Math.round(p.minor / p.pulls);

// Summer per kjøpstype de siste n månedene, størst først, uten tomme typer. Ukjent type telles som Other.
export function byType(log, now, n = 12) {
  const keys = new Set(monthTotals([], now, n).map((m) => m.key));
  const totals = {};
  for (const e of log || []) {
    if (!keys.has(monthKey(e.date))) continue;
    const t = TYPES.includes(e.type) ? e.type : 'other';
    totals[t] = (totals[t] || 0) + e.amount;
  }
  return TYPES.filter((t) => totals[t]).map((t) => ({ type: t, label: TYPE_LABEL[t], total: totals[t] })).sort((a, b) => b.total - a.total);
}

// Summer per spill de siste n månedene, størst først. Ukjente spill-id-er hoppes over; spill uten kjøp er ikke med.
export function byGame(all, games, now, n = 12) {
  const keys = new Set(monthTotals([], now, n).map((m) => m.key));
  return (games || [])
    .map((game) => ({ game, total: sum(logOf(all?.[game.id]).filter((e) => keys.has(monthKey(e.date)))) }))
    .filter((g) => g.total > 0)
    .sort((a, b) => b.total - a.total);
}

// Månedsbudsjettet mot denne måneden. null uten budsjett. share går aldri over 1.
export function budgetStatus(log, budget, now) {
  if (!Number.isInteger(budget) || budget <= 0) return null;
  const spent = monthTotals(log, now, 1)[0].total;
  return { spent, budget, left: Math.max(0, budget - spent), over: Math.max(0, spent - budget), share: Math.min(1, spent / budget) };
}

// Endringer gir nytt verdiobjekt og rører aldri input. Ukjent id er en no-op (samme innhold).
const base = (value) => ({ ...(value || {}), log: logOf(value).slice() });
export const addEntry = (value, entry) => { const v = base(value); v.log.push(entry); return v; };
export const updateEntry = (value, id, entry) => { const v = base(value); v.log = v.log.map((e) => (e.id === id ? { ...entry, id } : e)); return v; };
export const removeEntry = (value, id) => { const v = base(value); v.log = v.log.filter((e) => e.id !== id); return v; };
// Budsjett satt eller fjernet (tom, 0 eller null fjerner).
export function setBudget(value, minor) {
  const v = base(value);
  if (Number.isInteger(minor) && minor > 0) v.budget = minor;
  else delete v.budget;
  return v;
}
export const atCap = (value) => logOf(value).length >= MAX_LOG;

// Ny id: små bokstaver og tall, 10 tegn.
export const newId = () => Array.from({ length: 10 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');

// Skjemaet (tekstfelt) til en oppføring, eller en feilmelding. now brukes til "ikke i fremtiden".
export function fromForm(f, now, id) {
  const name = String(f.name || '').trim();
  if (!pulls.validDay(f.date)) return { error: 'Enter a valid date.' };
  if (f.date > dayKey(now)) return { error: 'Date cannot be in the future.' };
  if (!name) return { error: 'Give the purchase a name.' };
  const amount = parseAmount(f.amount);
  if (amount === null) return { error: 'Enter an amount above 0.' };
  const entry = { id, date: f.date, type: TYPES.includes(f.type) ? f.type : 'other', name, amount };
  const p = String(f.pulls ?? '').trim();
  if (p) {
    if (!/^\d+$/.test(p) || Number(p) < 1 || Number(p) > 2000) return { error: 'Pulls must be a whole number from 1 to 2000.' };
    entry.pulls = Number(p);
  }
  const note = String(f.note || '').trim();
  if (note) entry.note = note.slice(0, 80);
  return { entry: cleanEntry(entry) ? entry : null, error: cleanEntry(entry) ? null : 'Check the purchase.' };
}

// Rad-dato: "12 Dec", med år når det ikke er i år.
export function dateLabel(date, now) {
  const [y, m, d] = date.split('-').map(Number);
  const label = `${d} ${MONTHS[m - 1].slice(0, 3)}`;
  return y === new Date(now).getFullYear() ? label : `${label} ${y}`;
}
