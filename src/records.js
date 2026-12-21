// Ren logikk for Hall of fame (testes i test/records.test.mjs): rangering av builds per stat, personlige
// rekorder, logg over hvem som hadde førsteplassen når, og rekord-info til karaktersidene.
// Ingen spillnavn her: hvilke stats som rangeres kommer fra spillmodulen (`records` i src/games/, se
// genshin-records.js): stats = [{ key, label, unit, digits, value(build), piece?(relic) }].
import { snapshotsFor } from './compare.js';

// Hjelper: et gyldig, positivt tall, ellers null. 0 og tomme verdier rangeres ikke.
const num = (v) => (Number.isFinite(v) && v > 0 ? v : null);
const valueOf = (def, build) => num(def?.value?.(build));

// Tallet som tekst: "42.8", "51,204", "268.0%".
export function formatValue(def, v) {
  if (!Number.isFinite(v)) return '–';
  const digits = def?.digits ?? 0;
  const text = digits ? v.toFixed(digits) : Math.round(v).toLocaleString('en-US');
  return `${text}${def?.unit || ''}`;
}

// Én rad per karakter som har en build, med bildene (eldst først) fra historikken.
// characters: [{ id, name, ... }]; builds: { chars: { spillets-id: build } } (som state.builds[spill]);
// history: { spillets-id: [{ at, build }] } (state.history[spill]); detailsOf(c) gir detaljene med `enka` og `alt`.
export function entriesFor(characters, builds, history, detailsOf) {
  const out = [];
  for (const c of characters || []) {
    const d = detailsOf?.(c);
    const ids = d?.enka ? [d.enka, ...(d.alt || [])] : [];
    const build = ids.map((id) => builds?.chars?.[id]).find(Boolean) || null;
    const snaps = snapshotsFor(history, ids).reverse(); // eldst først
    if (!build && !snaps.length) continue;
    out.push({ id: c.id, name: c.name, element: c.element || null, rarity: c.rarity || null, icon: c.icon || c.remote || null, build, snaps });
  }
  return out;
}

// Rangering for én stat: størst først. Lik verdi gir lik plass (1, 1, 3), og likt sorteres på navn.
// Karakterer uten verdi (ingen build, stat som ikke er lest, 0) tas ikke med.
export function rank(entries, def) {
  const rows = [];
  for (const e of entries || []) {
    const value = valueOf(def, e.build);
    if (value !== null) rows.push({ ...e, value });
  }
  rows.sort((a, b) => b.value - a.value || String(a.name).localeCompare(String(b.name)));
  let place = 0;
  return rows.map((r, i) => {
    if (i === 0 || r.value !== rows[i - 1].value) place = i + 1;
    return { ...r, rank: place };
  });
}

// Alle med plass 1-3 (flere ved likt), for pallen. Tom liste når ingen har verdi.
export const podium = (ranked) => ranked.filter((r) => r.rank <= 3).slice(0, 5);

// Beste enkeltdel (artefakt) etter def.piece, eller null når spillet ikke har det eller ingen har deler.
export function bestPiece(entries, def) {
  if (!def?.piece) return null;
  let best = null;
  for (const e of entries || []) {
    for (const r of e.build?.relics || []) {
      const v = num(def.piece(r));
      if (v !== null && (!best || v > best.value)) best = { id: e.id, name: e.name, icon: e.icon, slot: r.slot || null, value: v, relic: r };
    }
  }
  return best;
}

// Loggen for én stat: hver gang førsteplassen byttet hender eller rekorden økte.
// Går gjennom alle bilder i tidsrekkefølge. Gir [{ at, id, name, value, from, fromName, kind, delta }], eldst først.
//   kind: 'first' (første skann), 'took' (tok over fra en annen), 'inherited' (lederen falt og en annen overtok),
//         'improved' (lederen satte ny rekord). delta: endring mot forrige rekord, eller null.
export function recordLog(entries, def) {
  const names = Object.fromEntries((entries || []).map((e) => [e.id, e.name]));
  const events = [];
  for (const e of entries || []) {
    for (const s of e.snaps || []) {
      if (Number.isFinite(s?.at)) events.push({ at: s.at, id: e.id, value: valueOf(def, s.build) });
    }
  }
  events.sort((a, b) => a.at - b.at || String(a.id).localeCompare(String(b.id)));
  const cur = new Map();
  const log = [];
  let leader = null;
  let leaderValue = null; // lederens verdi akkurat nå (loggen har rekorden)
  let i = 0;
  while (i < events.length) {
    const at = events[i].at;
    const touched = new Set();
    for (; i < events.length && events[i].at === at; i++) {
      touched.add(events[i].id);
      if (events[i].value === null) cur.delete(events[i].id);
      else cur.set(events[i].id, events[i].value);
    }
    // Ny leder: høyest verdi; ved likt beholder den sittende plassen, ellers den med lavest id.
    let max = -Infinity;
    for (const v of cur.values()) max = Math.max(max, v);
    if (max === -Infinity) { leader = null; continue; }
    const tops = [...cur].filter(([, v]) => v === max).map(([id]) => id).sort((x, y) => String(x).localeCompare(String(y)));
    const next = { id: tops.includes(leader) ? leader : tops[0], value: max };
    const prev = leader === null ? null : { id: leader, value: leaderValue, logged: log[log.length - 1].value };
    if (prev === null) log.push({ at, id: next.id, name: names[next.id], value: next.value, from: null, fromName: null, kind: 'first', delta: null });
    else if (next.id !== prev.id) log.push({ at, id: next.id, name: names[next.id], value: next.value, from: prev.id, fromName: names[prev.id], kind: touched.has(next.id) ? 'took' : 'inherited', delta: touched.has(next.id) ? next.value - prev.value : null });
    else if (next.value > prev.logged) log.push({ at, id: next.id, name: names[next.id], value: next.value, from: null, fromName: null, kind: 'improved', delta: next.value - prev.logged });
    leader = next.id;
    leaderValue = next.value;
  }
  return log;
}

// Rekordverdien over tid, til grafen: [{ at, value }].
export const recordSeries = (log) => log.map((l) => ({ at: l.at, value: l.value }));

// Når karakteren sist tok førsteplassen og har holdt den siden (ms), eller null når den ikke leder nå.
export function holdingSince(log, id) {
  if (!log.length || log[log.length - 1].id !== id) return null;
  let at = null;
  for (let i = log.length - 1; i >= 0 && log[i].id === id; i--) at = log[i].at;
  return at;
}

// Rekordinfo om én karakter i én stat, til karaktersiden: { rank, total, value, leader, gap, first, since } eller null
// når karakteren ikke har verdi i denne statten. gap: hvor mye som mangler til rekorden (0 for lederen).
export function characterRecord(entries, def, id) {
  const ranked = rank(entries, def);
  const me = ranked.find((r) => r.id === id);
  if (!me) return null;
  const lead = ranked[0];
  const first = me.rank === 1;
  const since = first ? holdingSince(recordLog(entries, def), id) : null;
  return { rank: me.rank, total: ranked.length, value: me.value, leader: lead.id === id ? null : { id: lead.id, name: lead.name, value: lead.value }, gap: lead.value - me.value, first, since };
}

// Alle stats for én karakter, bare de der den har verdi. Gir [{ def, ...characterRecord }]. Tom liste uten stats/historikk.
export function characterRecords(entries, defs, id) {
  const out = [];
  for (const def of defs || []) {
    const r = characterRecord(entries, def, id);
    if (r) out.push({ def, ...r });
  }
  return out;
}

// Linjen på karaktersiden: { first, text } eller null. Har karakteren førsteplassen i en stat (den første i stat-listen):
// "Best crit value in your roster since 2 Dec 2026". Ellers den første statten med flere enn én rangert karakter:
// "#2 for crit value in your roster, 12.4 from the record". fmt: (ms) -> dato som tekst.
export function recordLine(records, fmt) {
  const list = (records || []).filter((r) => r.total > 1);
  const label = (def) => (def.label === def.label.toUpperCase() ? def.label : def.label.toLowerCase());
  const top = list.find((r) => r.first);
  if (top) return { first: true, text: `Best ${label(top.def)} in your roster${top.since ? ` since ${fmt(top.since)}` : ''}` };
  const r = list[0];
  if (!r) return null;
  return { first: false, text: `#${r.rank} for ${label(r.def)} in your roster, ${formatValue(r.def, r.gap)} from the record` };
}

// Hall of fame på tvers av spill: grupper [{ game, stats, entries }]. Spill uten stat-oppsett eller uten builds hoppes over.
// Gir [{ game, champions: [{ def, champion: { id, name, value }, runnersUp }] }].
export function acrossGames(groups) {
  const out = [];
  for (const g of groups || []) {
    if (!g?.stats?.length) continue;
    const champions = [];
    for (const def of g.stats) {
      const ranked = rank(g.entries, def);
      if (ranked.length) champions.push({ def, champion: ranked[0], count: ranked.length, tied: ranked.filter((r) => r.rank === 1).length });
    }
    if (champions.length) out.push({ game: g.game, champions });
  }
  return out;
}

// Empty text for a stat on Hall of fame. A label that already ends in "value" (Crit value) is not repeated.
export const noValueText = (label) => `No build has a ${/\bvalue$/i.test(String(label).trim()) ? String(label).trim() : `${String(label).trim()} value`} yet.`;
