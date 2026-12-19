// Ukentlig datasjekk: finner spilldata som snart går ut på dato, så den faste ukesrutinen
// (docs/ROUTINES.md) vet hva som må oppdateres: patchdatoer og endgame-nullstillinger i
// electron/games/*.cjs og de innebygde kopiene av bannere og events.
// Ren funksjon uten nett og filer; scripts/data-check.cjs leser filene og skriver rapporten.

const { patchStart } = require('./notify.cjs');
const { cmp } = require('./updateday.cjs');

const DAY = 24 * 60 * 60 * 1000;
const SOON = 14; // dager: en patch som ikke er bekreftet så tett på, må sjekkes nå
const OLD_SNAPSHOT = 14; // dager før en innebygd kopi regnes som gammel
const OLD_ANCHOR = 180; // dager: en "every"-nullstilling så gammel kan ha forskjøvet seg

const dayMs = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((b - a) / DAY);

// Nivåer: 'stale' = er allerede feil i appen, 'warn' = må sjekkes denne uka, 'info' = greit å vite.
function checkPatches(g, today) {
  const out = [];
  const known = g.patches?.known;
  if (!known?.length) return out;
  const [lastV, lastD] = known[known.length - 1];
  const last = dayMs(lastD);
  if (last >= today) {
    out.push({ level: 'ok', game: g.id, what: 'patches', text: `Next version ${lastV} on ${lastD} is in the file.` });
    return out;
  }
  if (!g.patches.cycle) {
    out.push({ level: 'warn', game: g.id, what: 'patches', text: `No date after ${lastV} (${lastD}) and no cycle. Add the next version when it is announced.` });
    return out;
  }
  let next = last + g.patches.cycle * DAY;
  if (next < today) {
    out.push({ level: 'stale', game: g.id, what: 'patches', text: `Predicted next version after ${lastV} (${isoDay(next)}) is already past. Add the real dates to patches.known.` });
    return out;
  }
  const left = daysBetween(today, next);
  const level = left <= SOON ? 'warn' : 'info';
  out.push({ level, game: g.id, what: 'patches', text: `Next version after ${lastV} is only predicted (${isoDay(next)}, in ${left} days). Confirm it once announced.` });
  return out;
}

// Livestream (spec 104): the next version starts within 21 days, so its stream date must be in livestream.known (official announcement).
const LIVESTREAM_SOON = 21;
function checkLivestream(g, today) {
  const known = g.patches?.known;
  if (!known?.length) return [];
  const cur = known.filter(([, d]) => dayMs(d) <= today).map(([v]) => v).sort(cmp).pop() || null;
  const entries = g.livestream?.known || [];
  const out = [];
  // Next version: the first known one that has not started, or the one predicted with patches.cycle.
  const upcoming = known.filter(([, d]) => dayMs(d) > today).sort((a, b) => (a[1] < b[1] ? -1 : 1))[0];
  let nextStart = upcoming ? dayMs(upcoming[1]) : null;
  let nextName = upcoming ? upcoming[0] : null;
  if (nextStart === null && g.patches.cycle) {
    const last = known[known.length - 1];
    nextStart = dayMs(last[1]) + g.patches.cycle * DAY;
    nextName = last[0];
  }
  const after = (v) => (cur === null ? true : cmp(v, cur) > 0);
  const hasEntry = entries.some((e) => after(e.version));
  if (nextStart !== null && nextStart >= today && daysBetween(today, nextStart) <= LIVESTREAM_SOON && !hasEntry) {
    out.push({ level: 'warn', game: g.id, what: 'livestream', text: `No livestream date after ${cur ?? nextName}. Check the official announcement.` });
  }
  for (const e of entries) {
    if (e.at && e.confirmed !== true && dayMs(e.date) >= today) out.push({ level: 'info', game: g.id, what: 'livestream', text: `Livestream time for ${e.version} is not confirmed.` });
    else if (e.at && e.confirmed === true && dayMs(e.date) >= today) out.push({ level: 'ok', game: g.id, what: 'livestream', text: `Livestream time for ${e.version} is confirmed.` });
  }
  return out;
}

// Daily check-in (spec 129): the official address must be copied from HoYoLAB by the weekly check, never typed from memory.
function checkCheckin(g) {
  if (!g.checkin) return [];
  if (g.checkin.url === null) return [{ level: 'warn', game: g.id, what: 'checkin', text: 'checkin.url is not filled. Copy the official check-in address from HoYoLAB.' }];
  return [{ level: 'ok', game: g.id, what: 'checkin', text: 'Check-in address is in the file.' }];
}

// Faste månedlige frister (idé 136, `expiring`): hver oppføring skal være bekreftet i spillet. Listen er tom til den er det.
function checkExpiring(g) {
  return (Array.isArray(g.expiring) ? g.expiring : []).map((x) => ({ level: 'info', game: g.id, what: 'expiring',
    text: `${x.name}: ${x.kind === 'shop' ? 'shop closes' : 'claim ends'} on day ${x.monthly} at ${x.at}. Confirm this against the game.` }));
}

function checkResets(g, today) {
  const out = [];
  for (const r of g.resets || []) {
    if (!r.every || !r.from) continue;
    const from = dayMs(r.from);
    const ahead = daysBetween(today, from);
    if (ahead > r.every) out.push({ level: 'warn', game: g.id, what: 'resets', text: `${r.name}: first known reset ${r.from} is more than one cycle away, so nothing shows before it. Add an earlier anchor.` });
    else if (-ahead > OLD_ANCHOR) out.push({ level: 'info', game: g.id, what: 'resets', text: `${r.name}: anchor ${r.from} is over ${OLD_ANCHOR} days old. Check that the ${r.every}-day cycle still lines up.` });
  }
  return out;
}

// Neste nullstilling (dag, UTC-midnatt) for en reset-regel fra og med i dag, eller null.
function nextResetDay(r, today) {
  if (r.monthly) {
    const t = new Date(today);
    for (let i = 0; i < 3; i++) {
      const d = Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + i, r.monthly);
      if (d >= today) return d;
    }
    return null;
  }
  if (r.every > 0 && r.from) {
    const from = dayMs(r.from);
    return from >= today ? from : from + Math.ceil((today - from) / DAY / r.every) * r.every * DAY;
  }
  return null;
}

// Lineups for endgame (src/data/<spill>-endgame.json): hver modus med en nullstilling i løpet av 14 dager må ha en syklus
// som starter den dagen. endgame = { cycles: [{ mode, start }] }.
function checkEndgame(endgame, games, today) {
  const out = [];
  const cycles = Array.isArray(endgame?.cycles) ? endgame.cycles : [];
  for (const g of (games || []).filter((x) => x.features?.includes('endgame'))) {
    for (const r of g.resets || []) {
      const day = nextResetDay(r, today);
      if (day === null) continue;
      const date = isoDay(day);
      const left = daysBetween(today, day);
      if (cycles.some((c) => c.mode === r.name && c.start === date)) {
        out.push({ level: 'ok', game: g.id, what: 'endgame', text: `Lineup for the ${r.name} reset on ${date} is in the file.` });
      } else {
        out.push({ level: left <= SOON ? 'warn' : 'info', game: g.id, what: 'endgame', text: `No lineup for the ${r.name} reset on ${date}` });
      }
    }
  }
  return out;
}

// Bosses (spec 165, src/data/<game>-bosses.json): how many bosses have no element advice, and advice for a weekly boss the game does not list.
// file = { bosses: [{ id, kind, elements?, avoid? }] }, weeklyIds = ids from the weekly boss list.
function checkBosses(file, weeklyIds, game = 'genshin', elementNames) {
  const list = Array.isArray(file?.bosses) ? file.bosses : [];
  const weekly = Array.isArray(weeklyIds) ? [...new Set(weeklyIds)] : []; // several materials can point at the same boss
  const valid = (l) => (Array.isArray(l) ? l : []).filter((e) => !elementNames || elementNames.includes(e));
  const has = (b) => valid(b.elements).length + valid(b.avoid).length > 0;
  const out = list.filter((b) => b.kind === 'weekly' && !weekly.includes(b.id))
    .map((b) => ({ level: 'warn', game, what: 'bosses', text: `Advice for unknown weekly boss ${b.id}` }));
  if (elementNames) {
    for (const b of list) for (const e of [...new Set([...(b.elements || []), ...(b.avoid || [])])]) if (!elementNames.includes(e)) out.push({ level: 'warn', game, what: 'bosses', text: `Unknown element ${e} for boss ${b.id}` });
  }
  const none = weekly.filter((id) => !list.some((b) => b.kind === 'weekly' && b.id === id && has(b))).length + list.filter((b) => b.kind === 'world' && !has(b)).length;
  out.push(none ? { level: 'info', game, what: 'bosses', text: `${none} bosses have no element advice` } : { level: 'ok', game, what: 'bosses', text: 'Every boss has element advice.' });
  return out;
}

// Patch changes (src/data/<spill>-patch-changes.json): nyeste versjon som har startet må være lest i de offisielle notatene.
function checkPatchChanges(g, data, today) {
  const started = (g.patches?.known || []).filter(([, d]) => dayMs(d) <= today).map(([v]) => v).sort(cmp);
  const v = started[started.length - 1];
  if (!g.features?.includes('patch-changes') || !v) return [];
  if (data?.versions?.[v]?.checked === true) return [{ level: 'ok', game: g.id, what: 'patch-changes', text: `Patch changes for ${v} are checked.` }];
  return [{ level: 'warn', game: g.id, what: 'patch-changes', text: `Patch changes for ${v} are not checked. Read the official update details.` }];
}

function checkSnapshot(name, snap, now, gameIds) {
  const out = [];
  if (!snap || typeof snap !== 'object') return [{ level: 'stale', game: null, what: name, text: `${name} snapshot is missing or unreadable.` }];
  const age = snap.updated ? daysBetween(snap.updated, now) : Infinity;
  if (age > OLD_SNAPSHOT) out.push({ level: 'warn', game: null, what: name, text: `${name} snapshot is ${Number.isFinite(age) ? `${age} days` : 'of unknown age'} old. Refresh it.` });
  for (const id of gameIds) {
    const list = Array.isArray(snap[id]) ? snap[id] : [];
    const ends = list.map((x) => x.end).filter(Number.isFinite);
    const latest = ends.length ? Math.max(...ends) : null;
    if (latest === null) out.push({ level: 'stale', game: id, what: name, text: `No ${name} in the snapshot.` });
    else if (latest < now) out.push({ level: 'stale', game: id, what: name, text: `Every ${name.replace(/s$/, '')} in the snapshot has ended (last ${isoDay(latest)}). Refresh it.` });
    else if (latest < now + 7 * DAY) out.push({ level: 'warn', game: id, what: name, text: `The snapshot's ${name} run out on ${isoDay(latest)}. Refresh it.` });
  }
  return out;
}

// games: liste fra electron/games; banners/events: innholdet i *-snapshot.json; now: ms.
function checkData({ games, banners, events, endgame, patchChanges, bosses, weeklyIds, elementNames, now = Date.now() }) {
  const today = dayMs(isoDay(now));
  const out = [];
  for (const g of games || []) out.push(...checkPatches(g, today), ...checkResets(g, today), ...checkCheckin(g), ...checkExpiring(g), ...checkLivestream(g, today));
  for (const game of games || []) {
    for (const e of game.doubleDrops || []) {
      if (patchStart(e.end, e.at) <= now) out.push({ level: 'info', game: game.id, what: 'doubleDrops', text: e.name + ' ended on ' + e.end });
    }
  }
  out.push(...checkEndgame(endgame, games, today));
  if (bosses) out.push(...checkBosses(bosses, weeklyIds, 'genshin', elementNames));
  for (const g of games || []) out.push(...checkPatchChanges(g, patchChanges?.[g.id], today));
  const has = (f) => (games || []).filter((g) => g.features?.includes(f)).map((g) => g.id);
  if (has('banners').length) out.push(...checkSnapshot('banners', banners, now, has('banners')));
  if (has('events').length) out.push(...checkSnapshot('events', events, now, has('events')));
  return out;
}

const ORDER = { stale: 0, warn: 1, info: 2, ok: 3 };
const LABEL = { stale: 'Out of date', warn: 'Check this week', info: 'Good to know', ok: 'OK' };

function report(findings, now = Date.now()) {
  const sorted = [...findings].sort((a, b) => ORDER[a.level] - ORDER[b.level]);
  const lines = [`# Atlas data check, ${isoDay(now)}`, ''];
  const todo = sorted.filter((f) => f.level === 'stale' || f.level === 'warn').length;
  lines.push(todo ? `${todo} ${todo === 1 ? 'thing needs' : 'things need'} updating.` : 'Nothing needs updating.', '');
  for (const level of Object.keys(ORDER)) {
    const group = sorted.filter((f) => f.level === level);
    if (!group.length) continue;
    lines.push(`## ${LABEL[level]}`, '');
    for (const f of group) lines.push(`- ${f.game ? `**${f.game}** ` : ''}(${f.what}) ${f.text}`);
    lines.push('');
  }
  return lines.join('\n');
}

const needsWork = (findings) => findings.some((f) => f.level === 'stale' || f.level === 'warn');

module.exports = { checkCheckin, SOON, OLD_SNAPSHOT, OLD_ANCHOR, checkData, checkEndgame, checkBosses, checkPatchChanges, report, needsWork };
