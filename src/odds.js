// Ren logikk for Odds-visningen: sjansen for å få målet med pullene man har. Eksakt dynamisk programmering over
// tilstanden (pity, garanti), ingen simulering. Testes i test/odds.test.mjs.
import { totalPulls } from './pulls.js';
import { nextPatch, incomeUntil, needFor } from './savings.js';

const EPS = 1e-12;
const CAP_FACTOR = 12; // pullsFor leter til hard * 12 pulls før den gir opp (null)

// cfg = { base, softStart, step, hard, featured, guaranteeAfterLoss }.
// Sannsynlighet for 5★ på pull nr. 1..hard (indeks 0 = pull 1). Siste pull er alltid 1.
export function rateCurve(cfg) {
  const hard = Math.max(1, Math.floor(cfg?.hard) || 1);
  const base = Math.min(1, Math.max(0, Number(cfg?.base) || 0));
  const step = Math.max(0, Number(cfg?.step) || 0);
  const soft = Number.isFinite(cfg?.softStart) ? cfg.softStart : hard + 1;
  const out = [];
  for (let n = 1; n <= hard; n++) out.push(n >= hard ? 1 : n >= soft ? Math.min(1, base + (n - soft + 1) * step) : base);
  return out;
}

const clampPity = (pity, hard) => (Number.isFinite(pity) ? Math.min(Math.max(Math.floor(pity), 0), hard - 1) : 0);

// Sjansen etter 0..maxPulls pulls (indeks = antall pulls). Pity >= hard regnes som at neste pull er garantert 5★.
export function chanceSeries(maxPulls, pity, guaranteed, cfg) {
  const rates = rateCurve(cfg);
  const hard = rates.length;
  const featured = Math.min(1, Math.max(0, Number.isFinite(cfg?.featured) ? cfg.featured : 1));
  const after = !!cfg?.guaranteeAfterLoss;
  const g0 = after && !!guaranteed ? 1 : 0;
  let dist = [new Array(hard).fill(0), new Array(hard).fill(0)];
  dist[g0][clampPity(pity, hard)] = 1;
  let done = 0;
  const out = [0];
  for (let i = 0; i < Math.max(0, Math.floor(maxPulls)); i++) {
    const next = [new Array(hard).fill(0), new Array(hard).fill(0)];
    for (let g = 0; g < 2; g++) {
      for (let k = 0; k < hard; k++) {
        const q = dist[g][k];
        if (!q) continue;
        const r = rates[k];
        const hit = q * r;
        const win = g ? hit : hit * featured;
        done += win;
        const lose = hit - win;
        if (lose) next[after ? 1 : 0][0] += lose;
        if (r < 1) next[g][k + 1] += q - hit;
      }
    }
    dist = next;
    out.push(1 - done < EPS ? 1 : Math.min(1, done)); // snap away float drift
  }
  return out;
}

// Sjansen (0..1) for å få det utvalgte 5★-et innen `pulls` pulls.
export function chanceWithin(pulls, pity, guaranteed, cfg) {
  const n = Number.isFinite(pulls) ? Math.max(0, Math.floor(pulls)) : 0;
  return n ? chanceSeries(n, pity, guaranteed, cfg)[n] : 0;
}

// Minste antall pulls med sjanse >= p, eller null hvis det ikke nås innen taket.
export function pullsFor(p, pity, guaranteed, cfg) {
  if (!(p > 0)) return 0;
  const cap = Math.max(1, Math.floor(cfg?.hard) || 1) * CAP_FACTOR;
  const s = chanceSeries(cap, pity, guaranteed, cfg);
  const i = s.findIndex((c) => c >= p - EPS);
  return i < 0 ? null : i;
}

// Er garantien kjent for banneret? Ja når banneret ikke har garanti, når et 5★ er logget der, eller når flagget er satt.
export function guaranteeKnown(pullsState, track, cfg) {
  if (!cfg?.guaranteeAfterLoss) return true;
  const log = Array.isArray(pullsState?.log) ? pullsState.log : [];
  return log.some((e) => e?.banner === track) || pullsState?.guaranteed?.[track] !== undefined;
}

const numbers = (pulls, pity, g, cfg) => ({
  now: chanceWithin(pulls.now, pity, g, cfg),
  byPatch: pulls.byPatch === null ? null : chanceWithin(pulls.byPatch, pity, g, cfg),
  atGoal: chanceWithin(pulls.atGoal, pity, g, cfg),
  need50: pullsFor(0.5, pity, g, cfg),
  need90: pullsFor(0.9, pity, g, cfg),
});

// Alt Odds-siden viser for ett mål. game = spilloppføring (pulls, savings, patches) med rates { <banner-id>: cfg },
// pullsState = state.pulls[game.id], savings = state.savings[game.id], target = { id, name, track? } (track = banner-id,
// standard første banner). Mål = verste fall fra Savings (needFor). Er garantien ukjent, er now/byPatch/atGoal null
// og begge tilfeller ligger i branches { guaranteed, fifty }.
export function oddsSummary(game, pullsState, savings, target, now = Date.now(), rates = game?.rates) {
  const banners = game?.pulls?.banners || [];
  const track = target?.track || banners[0]?.id;
  const banner = banners.find((b) => b.id === track);
  const cfg = rates?.[track];
  if (!banner || !cfg) return null;
  const rate = game.pulls.rate || 160;
  const pity = Math.max(0, pullsState?.pity?.[track] || 0);
  const have = totalPulls(pullsState?.wallet, rate);
  const patch = game.savings && game.patches ? nextPatch(game, now) : null;
  const income = patch ? incomeUntil(game.savings, savings, now, patch.day, rate) : null;
  const known = guaranteeKnown(pullsState, track, cfg);
  const flag = !!pullsState?.guaranteed?.[track];
  const goal = (g) => needFor({ hard: cfg.hard, soft: cfg.softStart, guarantee: !!cfg.guaranteeAfterLoss }, pity, g).worst;
  const mk = (g) => numbers({ now: have, byPatch: income ? have + income.pulls : null, atGoal: goal(g) }, pity, g, cfg);
  const out = { track, name: target?.name || banner.name, pity, have, patch, pullsByPatch: income ? have + income.pulls : null, known, guaranteed: known ? flag : null };
  if (known) return { ...out, goal: goal(flag), ...mk(flag) };
  return { ...out, goal: goal(false), now: null, byPatch: null, atGoal: null, need50: null, need90: null, branches: { guaranteed: { goal: goal(true), ...mk(true) }, fifty: { goal: goal(false), ...mk(false) } } };
}
