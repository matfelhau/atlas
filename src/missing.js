import { uiDate } from './labels.js';

// Pages without data (docs/specs/224.md, variant B). Pure helpers: a missing value is a muted dash with a reason, never 0 and never a guess.
export const DASH = '—';
export const DASH_LABEL = 'Unknown';
export const REASON = { add: 'Not recorded', history: 'No recorded sessions', reader: 'Automatic reading not available' };
const ORDER = ['add', 'history', 'reader'];

const has = (v) => (typeof v === 'number' ? Number.isFinite(v) : typeof v === 'string' && v !== '');

// kind: value (confirmed, also 0), seen (last known number), add (player can type it), history (no sessions yet), reader (game has no reader).
export function valueState({ value, last = null, why = 'add' } = {}) {
  if (has(value)) return { kind: 'value', text: String(value), note: '', action: false };
  if (last && has(last.value)) return { kind: 'seen', text: String(last.value), note: '', action: false, at: last.at };
  const kind = ORDER.includes(why) ? why : 'add';
  return { kind, text: DASH, note: REASON[kind], action: kind === 'add' };
}

// The one muted line under a stat row: each reason once, in the order add, history, reader.
export function reasonLine(states = []) {
  const kinds = new Set(states.filter((s) => s && ORDER.includes(s.kind)).map((s) => s.kind));
  return ORDER.filter((k) => kinds.has(k)).map((k) => `${REASON[k]}.`).join(' ');
}

export function seenText(at, now = Date.now()) {
  const year = new Date(at).getFullYear() !== new Date(now).getFullYear();
  return `Last seen ${uiDate(at, year ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' })}`;
}

// For tests: the text of every element with class big or stat-value that starts with "Unknown".
export function bigUnknown(html) {
  const out = [];
  const re = /<(\w+)[^>]*class="([^"]*)"[^>]*>/g;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    if (!/(^|\s)(big|stat-value)(\s|$)/.test(m[2])) continue;
    const rest = html.slice(m.index + m[0].length);
    let depth = 1; let end = rest.length;
    for (const t of rest.matchAll(/<(\/?)(\w+)[^>]*?(\/?)>/g)) {
      if (t[3] === '/' || /^(img|br|input|hr)$/i.test(t[2])) continue;
      depth += t[1] ? -1 : 1;
      if (depth === 0) { end = t.index; break; }
    }
    const text = rest.slice(0, end).replace(/<[^>]*>/g, '').trim();
    if (text.startsWith('Unknown')) out.push(text);
  }
  return out;
}
