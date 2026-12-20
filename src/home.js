import { uiDate } from './labels.js';
import { summary, format, fullAt, num, reserveSummary, reserveFullAt, reserveValue } from './stamina.js';
import { overview } from './checklist.js';
import { gameEvents, startOfDay } from './time.js';
import { effective, visible } from './shelf.js';
import { homePart } from './dailyRead.js';

// Ren logikk for Home-fanen "Today": én statuslinje per spill. Testes i test/home.test.mjs.
// Alt er faste tidspunkt og tall regnet ut når siden tegnes, ingen nedtelling.

const WINDOW = 200 * 86_400_000; // hvor langt frem vi leter etter neste patch

const dateText = (t) => uiDate(t, { weekday: 'short', day: 'numeric', month: 'short' });

// Neste patch (ny versjon) fra i dag, eller null. Forventet dato får ~ foran.
export function nextPatch(game, now) {
  const today = startOfDay(now);
  let list = [];
  try { list = gameEvents(game, today + WINDOW); } catch { return null; }
  const e = list.filter((x) => x.kind === 'update' && x.day >= today)[0];
  return e || null;
}

// [{ game, parts: [{ text, strong? }], empty }] i samme rekkefølge som spillene.
// Spill uten data får tom parts og empty: true (UI viser "Nothing tracked yet").
export function statusLines(state, now = Date.now()) {
  const games = Array.isArray(state?.games) ? state.games : [];
  const ov = overview(games, state?.checklist, now);
  const byId = new Map(ov.rows.map((r) => [r.game.id, r]));
  return games.filter((g) => visible(effective(state?.shelf?.[g.id], g, state?.sessions, now))).map((game) => {
    const parts = [];
    const s = game.stamina ? summary(state?.stamina?.[game.id], now, game.stamina) : null;
    if (s) {
      parts.push({ text: `${game.stamina.name} ${num(s.current)}/${num(s.max)}`, strong: true });
      parts.push({ text: s.over ? s.text : `Full ${format(fullAt(state.stamina[game.id].value, state.stamina[game.id].at, game.stamina), now, true)}` });
    }
    const daily = homePart(game, state?.dailyRead?.[game.id], now);
    if (daily) parts.push(daily);
    const c = byId.get(game.id);
    if (c) parts.push({ text: `Checklist ${c.done}/${c.total} done` });
    const p = nextPatch(game, now);
    if (p) parts.push({ text: `${p.version ?? 'Update'} ${p.expected ? '~' : ''}${dateText(p.at || p.day)}` });
    return { game, parts, empty: parts.length === 0 };
  });
}

// Stamina-stripen øverst på Home (spec 220): ett kort per synlig spill med stamina, i spillrekkefølge.
// set er false uten lest verdi (current, pct, text og seen er da null). Alt er faste tidspunkt, ingen nedtelling.
export function staminaStrip(state, now = Date.now()) {
  const games = Array.isArray(state?.games) ? state.games : [];
  return games.filter((g) => g.stamina && visible(effective(state?.shelf?.[g.id], g, state?.sessions, now))).map((game) => {
    const cfg = game.stamina;
    const entry = state?.stamina?.[game.id];
    const s = summary(entry, now, cfg);
    const res = reserveSummary(entry && typeof entry === 'object' ? entry : null, now, cfg);
    let reserve = null;
    if (res) {
      const at = res.set && res.max !== null ? reserveFullAt(entry, cfg) : null;
      reserve = {
        label: res.set ? `Reserve ${reserveValue(res, '')}` : 'Reserve not read',
        text: !res.set ? '' : res.max === null || at === null ? 'Fill time unknown' : res.full ? `Full since ${format(at, now)}` : `Full ${format(at, now)}`,
        full: res.full,
      };
    }
    return {
      game, name: cfg.name, set: !!s,
      current: s ? num(s.current) : null, max: num(cfg.max), pct: s ? s.pct : null,
      lost: s ? s.lost : false, text: s ? s.text : null, seen: s ? s.seen : null, reserve,
    };
  });
}
