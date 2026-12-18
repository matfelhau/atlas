// Ren logikk for personvern (idé 54): hvem ser hva, og forhåndsvisningen "What a friend would see".
// Valideringen er delt med main (electron/privacy.cjs). Testes i test/privacy.test.mjs. Ingenting sendes noe sted.
import privacy from '../electron/privacy.cjs';
import { playedLast, hours } from './time.js';

export const { ITEMS, LEVELS, DEFAULT_LEVEL, defaultPrivacy, privacyOk, normalize, withLevel } = privacy;

export const LEVEL_LABELS = { nobody: 'Nobody', groups: 'Groups', friends: 'Friends' };

export const ITEM_INFO = {
  status: { label: 'Status', text: 'Which game you have open, never for how long' },
  playtime: { label: 'Play time', text: 'Your play time in the last 7 days' },
  roster: { label: 'Characters', text: 'How many characters you own, from your scanned roster' },
  uid: { label: 'In-game UID', text: 'The UIDs saved on your profile' },
};

export const VIEWERS = ['friend', 'group', 'stranger'];
export const VIEWER_LABELS = { friend: 'Friend', group: 'Group member', stranger: 'Stranger' };

// Nivå -> hvilken seer som får se. Nobody gir ingen; en ukjent seer (eller ukjent nivå) får aldri se noe.
const AUDIENCE = { groups: 'group', friends: 'friend' };

// Kan denne seeren se denne tingen? p: lagrede valg (ugyldig/manglende = nobody).
export function canSee(p, item, viewer) {
  if (!privacy.itemOk(item) || !VIEWERS.includes(viewer)) return false;
  return AUDIENCE[normalize(p)[item]] === viewer;
}

// Hvorfor en ting er skjult for denne seeren (kort tekst), eller null når den vises.
export function hiddenReason(p, item, viewer) {
  if (canSee(p, item, viewer)) return null;
  const level = normalize(p)[item];
  if (level === 'groups') return 'Hidden · only groups';
  if (level === 'friends') return 'Hidden · only friends';
  return 'Hidden';
}

// Lokale data fra appens state, uten demo-data: { playing: [navn], playMs, roster, uids: [{ game, uid }] }.
// Manglende data er null (ikke 0 eller oppdiktet). sessions skal bare være ekte økter.
export function localData({ games = [], playing = [], sessions = [], owned = null, uids = null } = {}, now = Date.now()) {
  const name = (id) => games.find((g) => g.id === id)?.name;
  const rosterCount = owned && typeof owned === 'object'
    ? Object.values(owned).reduce((n, ids) => n + (Array.isArray(ids) ? ids.length : 0), 0) : 0;
  const uidList = uids && typeof uids === 'object'
    ? Object.entries(uids).filter(([, u]) => typeof u === 'string' && u.trim()).map(([game, uid]) => ({ game: name(game) || game, uid: uid.trim() })) : [];
  return {
    playing: playing.map(name).filter(Boolean),
    playMs: Array.isArray(sessions) && sessions.length ? playedLast(sessions, 7, now) : null,
    roster: rosterCount > 0 ? rosterCount : null,
    uids: uidList.length ? uidList : null,
  };
}

// Det en seer ville sett, per ting: [{ id, label, shown, value }]. Skjulte ting viser bare at de er skjult.
// Tillatt, men uten data: "No data yet" (shown: true) i stedet for å dikte opp noe.
export function preview(p, viewer, data = {}) {
  const d = data || {};
  const value = {
    status: () => (Array.isArray(d.playing) ? (d.playing.length ? `Playing ${d.playing.join(', ')}` : 'Not playing') : null),
    playtime: () => (Number.isFinite(d.playMs) && d.playMs >= 0 ? `${hours(d.playMs)} this week` : null),
    roster: () => (Number.isInteger(d.roster) && d.roster > 0 ? `${d.roster} ${d.roster === 1 ? 'character' : 'characters'}` : null),
    uid: () => (Array.isArray(d.uids) && d.uids.length ? d.uids.map((u) => `${u.game} ${u.uid}`).join(' · ') : null),
  };
  return ITEMS.map((id) => {
    const shown = canSee(p, id, viewer);
    return { id, label: ITEM_INFO[id].label, shown, value: shown ? (value[id]() ?? 'No data yet') : hiddenReason(p, id, viewer) };
  });
}

// En kort oppsummering til toppen av siden: "Nothing is shared" eller antall ting som deles.
export function summary(p) {
  const n = ITEMS.filter((i) => normalize(p)[i] !== DEFAULT_LEVEL).length;
  return n === 0 ? 'Nothing is shared' : `${n} of ${ITEMS.length} items shared`;
}
