// Lokal feil- og krasjlogg (errors.json i datamappen). Ingenting sendes ut av maskinen.
// Ren logikk (entry/add/summary) testes i test/errorlog.test.cjs; ErrorLog-klassen leser og skriver fila.
const fs = require('fs');
const path = require('path');

const MAX = 200; // eldste oppføringer kastes
const MERGE_MS = 60_000; // samme feil innen ett minutt blir én oppføring med count
const KINDS = ['main', 'renderer', 'render', 'crash', 'promise'];

const str = (v, n) => String(v ?? '').slice(0, n);

// Én oppføring fra en feil (Error, streng eller hva som helst). null hvis det ikke er noe å logge.
function entry(kind, err, { where = '', version = '' } = {}, now = Date.now()) {
  if (!KINDS.includes(kind)) return null;
  const message = str(err && typeof err === 'object' ? err.message || err.reason || err.name : err, 500).trim();
  if (!message) return null;
  const stack = err && typeof err === 'object' && typeof err.stack === 'string' ? str(err.stack, 2000) : '';
  return { t: now, kind, message, stack, where: str(where, 200), version: str(version, 40), count: 1 };
}

// Ny liste med oppføringen lagt til. Lik feil (kind + message + where) rett etter forrige øker bare count.
function add(list, e, max = MAX) {
  const prev = Array.isArray(list) ? list.filter((x) => x && typeof x.t === 'number') : [];
  if (!e) return prev;
  const i = prev.findIndex((x) => x.kind === e.kind && x.message === e.message && x.where === e.where && e.t - x.last < MERGE_MS);
  if (i >= 0) {
    const next = [...prev];
    next[i] = { ...prev[i], count: (prev[i].count || 1) + 1, last: e.t };
    return next;
  }
  return [...prev, { ...e, last: e.t }].slice(-max);
}

// Kort oppsummering for Settings og QA: antall (med gjentakelser) og siste.
function summary(list, since = 0) {
  const l = (Array.isArray(list) ? list : []).filter((x) => (x.last ?? x.t) >= since);
  return { entries: l.length, total: l.reduce((n, x) => n + (x.count || 1), 0), crashes: l.filter((x) => x.kind === 'crash').length, latest: l.at(-1) || null };
}

// Antall oppføringer nyere enn `at` (ms), for «No new errors» i footeren.
function newSince(list, at = 0) {
  return (Array.isArray(list) ? list : []).filter((x) => x && (x.last ?? x.t) > at).length;
}

// Rapport som tekst (kopieres eller legges ved en feilmelding).
function report(list) {
  return (Array.isArray(list) ? list : []).map((x) => `${new Date(x.t).toISOString()} ${x.kind}${x.count > 1 ? ` x${x.count}` : ''} ${x.where ? `[${x.where}] ` : ''}${x.message}${x.version ? ` (Atlas ${x.version})` : ''}${x.stack ? `\n${x.stack}` : ''}`).join('\n\n');
}

class ErrorLog {
  constructor(dir, version = '') {
    this.file = path.join(dir, 'errors.json');
    this.version = version;
    try { this.list = add(JSON.parse(fs.readFileSync(this.file, 'utf8')), null); } catch { this.list = []; }
  }
  log(kind, err, where = '') {
    const e = entry(kind, err, { where, version: this.version });
    if (!e) return false;
    this.list = add(this.list, e);
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.list));
      fs.renameSync(this.file + '.tmp', this.file);
    } catch { /* loggen må aldri selv krasje appen */ }
    return true;
  }
  clear() { this.list = []; try { fs.rmSync(this.file, { force: true }); } catch { /* ignorer */ } }
}

// Logs an error and calls onNew() when a new entry was stored (the footer's error counter push).
// Shared by the main-process logger and the renderer's log-error IPC handler.
function logAndNotify(log, onNew, kind, err, where = '') {
  const stored = !!log?.log(kind, err, where);
  if (stored && onNew) onNew();
  return stored;
}
const RENDERER_KINDS = ['renderer', 'render', 'promise'];
function logRendererError(log, onNew, kind, message, stack, where) {
  return RENDERER_KINDS.includes(kind) ? logAndNotify(log, onNew, kind, { message, stack }, where) : false;
}

module.exports = { MAX, MERGE_MS, KINDS, entry, add, summary, newSince, report, logAndNotify, logRendererError, ErrorLog };
