import { restDays, restsToday } from './breaks.js';
import { uiDate } from './labels.js';
// Ren logikk for spillets Overview-side: nøkkeltall, "Next up", "Jump back in" og Compact/Rich.
// Testes i test/overview.test.mjs. Validering og lagring er delt med main (electron/overview.cjs).
import shared from '../electron/overview.cjs';
import { versionsFrom } from './versions.js';
import { streak, resetEvents, startOfDay, duration, hours, DAY } from './time.js';
import { summary, format, num } from './stamina.js';
import { nextReset } from './checklist.js';
import { nextPatch } from './home.js';
import { doFirst } from './updateDay.js';

export const { MODES, DEFAULT_MODE, validMode, validPage, withMode, withLast } = shared;

const WINDOW = 90 * DAY;
const dateText = (t) => uiDate(t, { weekday: 'short', day: 'numeric', month: 'short' });

// Pin IDs are scoped to the current game. Fill the remaining places in catalogue order.
export function quickCharacters(characters = [], owned = [], pins = []) {
  const have = new Set(owned);
  const available = new Map(characters.filter(c => have.has(c.id)).map(c => [c.id, c]));
  const result = [];
  for (const id of [...pins, ...available.keys()]) {
    if (!available.has(id)) continue;
    result.push(available.get(id));
    available.delete(id);
    if (result.length === 4) break;
  }
  return result;
}

// Valgt visning for ett spill; ukjent eller manglende verdi gir standard.
export const modeFor = (modes, gameId) => {
  const m = modes && typeof modes === 'object' ? modes[gameId] : undefined;
  return validMode(m) ? m : DEFAULT_MODE;
};

// Nøkkeltall: opptil `max` ruter { key, label, value, note? }, valgt etter det spillet har data for.
// Rekkefølge: spilletid (denne versjonen, ellers siste 30 dager), økter, karakterer, stamina, streak, snitt per økt.
// skip = nøkler som ikke skal med (kortene under viser dem allerede); fjernes før `max` kuttes.
// feats = features(game); data = { sessions (kun dette spillet), owned (id-liste), total (antall karakterer), stamina (lagret oppføring) }.
export function kpis(game, feats = [], data = {}, now = Date.now(), max = 4, skip = []) {
  const list = (data.sessions || []).filter((s) => s && s.end > s.start);
  const out = [];
  const ver = versionsFrom(game, now).find((v) => v.now);
  const inScope = ver ? list.filter((s) => s.end > ver.start) : list.filter((s) => s.end > now - 30 * DAY);
  const scope = ver ? `This version${ver.name ? ` ${ver.name}` : ''}` : 'Last 30 days';
  const ms = inScope.reduce((n, s) => n + (ver ? Math.min(s.end, now) - Math.max(s.start, ver.start) : Math.min(s.end, now) - Math.max(s.start, now - 30 * DAY)), 0);
  if (list.length) {
    out.push({ key: 'time', label: scope, value: hours(Math.max(0, ms)) });
    out.push({ key: 'sessions', label: 'Sessions', value: String(inScope.length), note: scope.toLowerCase() });
  }
  if (feats.includes('characters') && Array.isArray(data.owned) && data.total > 0) {
    out.push({ key: 'characters', label: 'Characters', value: `${data.owned.length}`, note: `of ${data.total}` });
  }
  const st = game?.stamina && data.stamina ? summary(data.stamina, now, game.stamina) : null;
  if (st) out.push({ key: 'stamina', label: game.stamina.name, value: num(st.current), note: `of ${num(st.max)}` });
  if (list.length) {
    const s = streak(list, now, restDays(data.breaks, game.id));
    const rest = restsToday(data.breaks, game.id, now);
    if (s.current || rest) out.push({ key: 'streak', ...(rest && { rest }), label: 'Daily streak', value: `${s.current} ${s.current === 1 ? 'day' : 'days'}`, note: `best ${s.best}` });
    out.push({ key: 'avg', label: 'Avg session', value: duration(list.reduce((n, s) => n + s.end - s.start, 0) / list.length) });
  }
  const available = out.filter(k => !skip.includes(k.key));
  const visible = available.slice(0, max);
  const resting = available.find(k => k.rest);
  if (resting && visible.length && !visible.includes(resting)) visible[visible.length - 1] = resting;
  return visible;
}

// "Next up": kommende datoer fra eksisterende data, tidligst først. Hver { key, label, at, when, expected }.
// state = { banners: liste for dette spillet }. Ingen nedtelling: bare faste tidspunkt.
export function nextUp(game, state = {}, now = Date.now(), max = 4) {
  if (!game) return [];
  const out = [];
  const reset = game.checklist?.reset;
  const rt = reset ? nextReset(now, reset) : null;
  if (rt !== null) out.push({ key: 'reset', label: 'Daily reset', at: rt, when: format(rt, now), expected: false });
  let evs = [];
  try { evs = resetEvents(game, now, now + WINDOW); } catch { /* ugyldig reset-oppsett */ }
  const seen = new Set();
  for (const e of evs) {
    if (seen.has(e.name)) continue;
    seen.add(e.name);
    const at = e.at ?? e.day;
    out.push({ key: `reset:${e.name}`, label: `${e.name} resets`, at, when: e.at ? format(e.at, now) : dateText(e.day), expected: false });
  }
  const p = nextPatch(game, now);
  if (p) {
    const at = p.at ?? p.day;
    out.push({ key: 'patch', label: p.version ? `Version ${p.version}` : 'New version', at, when: `${p.expected ? '~' : ''}${p.at ? format(p.at, now) : dateText(p.day)}`, expected: !!p.expected });
  }
  const ends = (Array.isArray(state.banners) ? state.banners : []).filter((b) => b && Number.isFinite(b.end) && b.start <= now && b.end > now).sort((a, b) => a.end - b.end)[0];
  if (ends) out.push({ key: 'banner', label: `${ends.name || 'Banner'} ends`, at: ends.end, when: format(ends.end, now), expected: false });
  return out.filter((x) => Number.isFinite(x.at) && x.at >= startOfDay(now)).sort((a, b) => a.at - b.at).slice(0, max);
}

// Siden som skal huskes som "siste": 'side' eller 'side/visning'. Oversikten og ukjente sider huskes ikke (null).
export function pageKey(item, view = '') {
  if (!item || item.key === 'overview' || item.external) return null;
  return view && item.views?.some((v) => v.key === view) ? `${item.key}/${view}` : item.key;
}

// "Jump back in": { label, href } til spillets siste side, eller null når den er borte fra menyen.
// En fjernet visning gir siden uten visning; en fjernet side gir ingen snarvei.
export function jumpBack(menu, last, gameId) {
  const key = last && typeof last === 'object' ? last[gameId] : null;
  if (!validPage(key)) return null;
  const [page, view = ''] = key.split('/');
  const item = (menu || []).flatMap((s) => s.items).find((i) => i.key === page && !i.external && i.key !== 'overview');
  if (!item) return null;
  const v = item.views?.find((x) => x.key === view);
  return v ? { label: `${item.label} · ${v.label}`, href: v.href } : { label: item.label, href: item.href };
}

// "Do first" på Overview (#103, Maya M9): første åpne punkt på Update day-sjekklista, med lenke til den siden.
// ticks = state.updateDay[spill]. Null når spillet ikke har versions, ingen versjon er kunngjort, eller alt er krysset av.
export function doFirstRow(game, feats = [], ticks = {}, now = Date.now(), currency = null) {
  if (!game?.id || !feats.includes('versions')) return null;
  const first = doFirst(game, ticks, now, currency);
  if (!first) return null;
  return { key: first.item.id, label: first.item.label, version: first.version, href: `#/game/${game.id}/versions/update` };
}
