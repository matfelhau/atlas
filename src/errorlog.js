// Feilloggen i rendereren: tekst til Settings › Data og hvordan feil meldes til main (testes i test/errorlog-ui.test.mjs).
import lib from '../electron/errorlog.cjs';

const { summary, report } = lib;
export { report };

const when = (t, now) => {
  const days = Math.floor((now - t) / 864e5);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
};

// Raden i Settings › Data: kort, uten tekniske detaljer.
export function errorLogText(list, now = Date.now()) {
  const s = summary(list);
  if (!s.entries) return 'No errors recorded. Atlas keeps a local log of errors and crashes here; nothing is sent anywhere.';
  const n = `${s.total} error${s.total === 1 ? '' : 's'}`;
  const c = s.crashes ? `, ${s.crashes} crash${s.crashes === 1 ? '' : 'es'}` : '';
  return `${n}${c}. Latest ${when(s.latest.last ?? s.latest.t, now)}: ${s.latest.message}. Stored only on this PC.`;
}

// Meld en feil til main. Kaster aldri (loggen skal ikke lage nye feil).
export function logError(kind, err, where = typeof location === 'undefined' ? '' : location.hash) {
  try {
    const message = err && typeof err === 'object' ? err.message || String(err.reason ?? '') : String(err ?? '');
    if (!message) return false;
    globalThis.window?.atlas?.logError?.(kind, message, err?.stack || '', where)?.catch?.(() => {});
    return true;
  } catch {
    return false;
  }
}
