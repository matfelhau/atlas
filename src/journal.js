// Ren logikk for Journal-fanen: tid per merkelapp og gruppering. Testes i test/journal.test.mjs.
// Validering og lagring er delt med main-prosessen (electron/journal.cjs).
import shared from '../electron/journal.cjs';
export const { GENERIC_TAGS, MAX_TAGS, MAX_NOTE, sessionKey, tagsFor, cleanEntry, applyJournal } = shared;

// Én rad per lagret økt, uten pausene som andre visninger regner med. En korrigert økt (src/away.js) er kuttet i biter
// før den slås sammen; her settes bitene sammen igjen til én rad med lagret start og slutt, strekkene og spilt tid.
export function journalSessions(sessions, away) {
  if (!Array.isArray(sessions)) return [];
  if (!sessions.some((s) => s?.ends || s?.rec)) return sessions;
  const rows = new Map(); // nøkkel -> rad for korrigerte økter
  return sessions.flatMap((s) => {
    const split = Array.isArray(s?.ends) && Array.isArray(s.starts) && s.ends.length === s.starts.length + 1 && !s.demo;
    const parts = split ? [s.start, ...s.starts].map((start, i) => ({ game: s.game, start, end: s.ends[i], rec: s.recs?.[i] ?? (i === 0 ? s.rec : undefined) })) : [s];
    return parts.flatMap((p) => {
      if (!p.rec || p.demo) return split ? [{ game: p.game, start: p.start, end: p.end }] : [p];
      const key = sessionKey(p.game, p.rec.start);
      if (rows.has(key)) return [];
      const ranges = away?.[key] || p.rec.away || [];
      const row = { game: p.game, start: p.rec.start, end: p.rec.end, away: ranges, played: p.rec.end - p.rec.start - ranges.reduce((n, r) => n + r.to - r.from, 0) };
      rows.set(key, row);
      return [row];
    });
  });
}

// Journalen til én økt ({ tags, note }), eller null når den ikke er merket.
// En sammenslått økt (electron/sessionmerge.cjs) har starttidene til alle delene i s.starts:
// da brukes første del som har en oppføring, så merking av senere deler ikke forsvinner.
export function entryFor(journal, s) {
  const start = entryStart(journal, s);
  return (s && !s.demo && journal?.[sessionKey(s.game, start)]) || null;
}

// Starttiden oppføringen over er lagret på (den delen som har en), ellers øktens start.
// Lagring skal skrive hit, så endring og sletting treffer den oppføringen som vises.
export function entryStart(journal, s) {
  if (!s || s.demo || !journal) return s?.start;
  return [s.start, ...(s.starts || [])].find((t) => journal[sessionKey(s.game, t)]) ?? s.start;
}

// Slår av/på en merkelapp i en oppføring (rent, muterer ikke).
export function toggleTag(entry, tag) {
  const tags = entry?.tags || [];
  return { tags: tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag], note: entry?.note || '' };
}

// Tid per merkelapp for øktene i [from, to): [{ tag, ms }], størst først, med umerket tid (tag: null) sist.
// Bare den delen av en økt som ligger i perioden teller, og bare spilt tid i en korrigert økt (away). En økt med flere merkelapper deles likt mellom dem,
// så summen alltid er lik spilletiden. Demo-økter telles aldri (de kan ikke merkes).
export function timeByTag(sessions, journal, range = {}, away) {
  const from = Number.isFinite(range.from) ? range.from : -Infinity;
  const to = Number.isFinite(range.to) ? range.to : Infinity;
  const ms = new Map();
  let untagged = 0;
  for (const s of journalSessions(sessions, away)) {
    if (!s || s.demo || !(s.end > s.start)) continue;
    const cut = (a, b) => Math.max(0, Math.min(b, s.end, to) - Math.max(a, s.start, from));
    const len = cut(s.start, s.end) - (s.away || []).reduce((n, r) => n + cut(r.from, r.to), 0); // bare spilt tid teller
    if (!(len > 0)) continue;
    const tags = entryFor(journal, s)?.tags || [];
    if (!tags.length) { untagged += len; continue; }
    for (const t of tags) ms.set(t, (ms.get(t) || 0) + len / tags.length);
  }
  const out = [...ms].map(([tag, v]) => ({ tag, ms: Math.round(v) })).sort((a, b) => b.ms - a.ms || a.tag.localeCompare(b.tag));
  if (untagged) out.push({ tag: null, ms: untagged });
  return out;
}

// Tekst når "Where the time went" er tom: demo-økter telles aldri, så si det i stedet for "ingenting".
export function emptyTagText(sessions) {
  const l = Array.isArray(sessions) ? sessions.filter(Boolean) : [];
  if (l.length && l.every((s) => s.demo)) return 'Demo sessions are not counted. Tag your own sessions to see where the time went.';
  return l.length ? 'Tag a session to see where the time went.' : 'Nothing to show yet.';
}

// Siste notater (nyeste først), for sidepanelet: [{ key, start, note }].
export function recentNotes(sessions, journal, n = 5) {
  return journalSessions(sessions)
    .map((s) => ({ s, e: entryFor(journal, s) })).filter((x) => x.e?.note)
    .sort((a, b) => b.s.start - a.s.start).slice(0, n)
    .map(({ s, e }) => ({ key: sessionKey(s.game, s.start), start: s.start, note: e.note }));
}
