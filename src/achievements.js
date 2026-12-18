// Ren logikk for Achievements-siden: Atlas sine egne prestasjoner, regnet lokalt fra økter, eide figurer og
// patch-datoer. Ingenting lagres: `at` (når den ble låst opp) utledes fra øktene. Testes i test/achievements.test.mjs.
import { daily, startOfDay, HOUR } from './time.js';
import { serverDay, SERVER } from './upgrades.js';

const DAY = 24 * HOUR;

// Demo-økter teller bare når det ikke finnes ekte data. Da kan demo aldri låse opp noe sammen med dine egne økter.
export function realSessions(sessions) {
  const list = Array.isArray(sessions) ? sessions.filter((s) => Number.isFinite(s?.start) && Number.isFinite(s?.end) && s.end >= s.start) : [];
  const real = list.filter((s) => !s.demo);
  return (real.length ? real : list).slice().sort((a, b) => a.start - b.start);
}

// Alt reglene trenger, regnet ut én gang. games: [{ id, patches: { known: [[versjon, 'YYYY-MM-DD']] } }].
export function buildContext({ sessions, owned, games = [] } = {}, now = Date.now()) {
  const list = realSessions(sessions);
  const ownedCount = Object.values(owned && typeof owned === 'object' ? owned : {})
    .reduce((n, ids) => n + (Array.isArray(ids) ? new Set(ids).size : 0), 0);
  return { sessions: list, ownedCount, games, now, days: daily(list) };
}

// Tid der den n-te økten som oppfyller `test` startet (null om det er færre).
const nthStart = (list, test, n) => {
  const hit = list.filter(test);
  return hit.length >= n ? hit[n - 1].start : null;
};

// Dagene (lokal midnatt) i sammenhengende rekker; gir dagen rekken nådde `goal` første gang, og lengste rekke.
export function runs(days, goal) {
  const sorted = [...days].sort((a, b) => a - b);
  let best = 0, run = 0, prev = null, at = null;
  for (const d of sorted) {
    const next = prev === null ? null : new Date(prev);
    if (next) next.setDate(next.getDate() + 1);
    run = next && next.getTime() === d ? run + 1 : 1;
    best = Math.max(best, run);
    if (run >= goal && at === null) at = d;
    prev = d;
  }
  return { best, at };
}

// Serverdøgn (dagnummer) for en patchdato 'YYYY-MM-DD'; null ved ugyldig dato.
const patchDay = (date) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY : null;
};

// Patcher som er ute nå, med tidspunkt (ms) for serverdøgnets start og slutt. Døgnet bytter ved resetten (04:00 servertid).
export function patchDays(games, now) {
  const out = [];
  for (const g of games) {
    for (const [version, date] of g?.patches?.known || []) {
      const day = patchDay(date);
      if (day === null) continue;
      const from = day * DAY - (SERVER.offset - SERVER.reset) * HOUR;
      if (from <= now) out.push({ game: g.id, version, from, to: from + DAY });
    }
  }
  return out;
}

const NIGHT_FROM = 0, NIGHT_TO = 5; // lokal tid [00:00, 05:00)
const hourOf = (t) => new Date(t).getHours();
const result = (value, goal, at = null) => ({ value: Math.min(value, goal), goal, done: value >= goal, at: value >= goal ? at : null });

// Reglene som data. unit brukes av siden til å vise fremdrift ('h' = timer, ellers antall).
export const RULES = [
  {
    id: 'night-owl', title: 'Night owl', unit: '', description: '10 sessions started between 00:00 and 05:00',
    progress: (c) => {
      const night = (s) => hourOf(s.start) >= NIGHT_FROM && hourOf(s.start) < NIGHT_TO;
      return result(c.sessions.filter(night).length, 10, nthStart(c.sessions, night, 10));
    },
  },
  {
    id: 'triple-threat', title: 'Triple threat', unit: '', description: 'Three different games on the same day',
    progress: (c) => {
      // Tidspunktet er starten på den første økten som gjorde dagen til tre spill.
      let best = 0, at = null;
      const byDay = new Map();
      for (const s of c.sessions) {
        for (let t = startOfDay(s.start); t < s.end; ) {
          const set = byDay.get(t) || new Set();
          set.add(s.game);
          byDay.set(t, set);
          if (set.size >= 3 && at === null) at = Math.max(s.start, t);
          best = Math.max(best, set.size);
          const d = new Date(t); d.setDate(d.getDate() + 1); t = d.getTime();
        }
      }
      return result(best, 3, at);
    },
  },
  {
    id: 'day-one', title: 'Day one', unit: '', description: 'Play on the release day of a version',
    progress: (c) => {
      let n = 0, at = null;
      for (const p of patchDays(c.games, c.now)) {
        // En økt som går over resetten teller for begge døgn.
        const hit = c.sessions.find((s) => s.game === p.game && s.start < p.to && s.end > p.from);
        if (hit) { n++; at = at === null ? Math.max(hit.start, p.from) : Math.min(at, Math.max(hit.start, p.from)); }
      }
      return result(n, 1, at);
    },
  },
  {
    id: 'century', title: 'Century', unit: 'h', description: '100 hours played in total',
    progress: (c) => {
      const goal = 100 * HOUR;
      let sum = 0, at = null;
      for (const s of c.sessions) {
        sum += s.end - s.start;
        if (at === null && sum >= goal) at = s.end - (sum - goal); // da grensen ble nådd inne i økten
      }
      return { ...result(sum, goal, at), value: Math.min(sum, goal) / HOUR, goal: 100 };
    },
  },
  {
    id: 'marathon', title: 'Marathon', unit: 'h', description: 'A single session of 4 hours or more',
    progress: (c) => {
      const goal = 4 * HOUR;
      let best = 0;
      for (const s of c.sessions) best = Math.max(best, s.end - s.start);
      const hit = c.sessions.find((s) => s.end - s.start >= goal);
      return { ...result(best, goal, hit ? hit.start + goal : null), value: Math.min(best, goal) / HOUR, goal: 4 };
    },
  },
  {
    // Eide figurer har ingen dato i dataene, så `at` er ukjent (null) selv om den er låst opp.
    id: 'collector', title: 'Collector', unit: '', description: 'Own 50 characters across your games',
    progress: (c) => result(c.ownedCount, 50, null),
  },
  {
    id: 'streak-7', title: 'Week streak', unit: '', description: 'Play 7 days in a row',
    progress: (c) => { const r = runs(c.days.keys(), 7); return result(r.best, 7, r.at); },
  },
  {
    id: 'streak-30', title: 'Month streak', unit: '', description: 'Play 30 days in a row',
    progress: (c) => { const r = runs(c.days.keys(), 30); return result(r.best, 30, r.at); },
  },
];

// Alle prestasjoner med fremdrift: låst opp først (nyeste først), så de lengst kommet.
export function evaluate(input, now = Date.now(), rules = RULES) {
  const ctx = buildContext(input, now);
  return sortAchievements(rules.map((r) => ({ id: r.id, title: r.title, description: r.description, unit: r.unit || '', ...r.progress(ctx) })));
}

export function sortAchievements(list) {
  const pct = (a) => (a.goal ? a.value / a.goal : 0);
  return list.slice().sort((a, b) => Number(b.done) - Number(a.done)
    || (a.done ? (b.at || 0) - (a.at || 0) : pct(b) - pct(a)));
}

// Sammendrag til toppkortene. Hele spillet er "denne måneden" etter lokal tid.
export function summary(list, now = Date.now()) {
  const done = list.filter((a) => a.done);
  const d = new Date(now);
  const month = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const latest = done.filter((a) => a.at).sort((a, b) => b.at - a.at)[0] || null;
  const next = list.filter((a) => !a.done && a.value > 0).sort((a, b) => b.value / b.goal - a.value / a.goal)[0] || null;
  return { earned: done.length, total: list.length, thisMonth: done.filter((a) => a.at >= month).length, latest, next };
}

// Visningstekst for fremdrift: "3 / 10" eller "2.5 / 4h".
export function progressText(a) {
  const n = (v) => (Number.isInteger(v) ? String(v) : (Math.round(v * 10) / 10).toString());
  return `${n(a.value)} / ${n(a.goal)}${a.unit}`;
}
