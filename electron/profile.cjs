// Lokal profil: én felles validering for main (set-profile) og renderer (src/profile.js). Testes i test/profile.test.cjs.
// Lagret form er ett vanlig objekt med versjonsfelt, så det kan synkes med en konto senere uten omskriving:
// { version: 1, name, avatar: { game, id } | null, banner: spillId | null, favourites: [{ game, id }], uids: { [spillId]: '123456789' } }
// Avatar og favoritter må være figurer brukeren eier; banner er bildet til et spill appen kjenner.

const VERSION = 1;
const NAME_MAX = 24;
const FAVOURITES_MAX = 6;
const UID_LENGTH = [9, 10]; // standard antall sifre; et spill kan overstyre med uidLength: [min, maks]

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

const emptyProfile = () => ({ version: VERSION, name: '', avatar: null, banner: null, favourites: [], uids: {} });

// Navn: trimmet, ett mellomrom, uten kontrolltegn, maks NAME_MAX tegn.
function cleanName(v) {
  if (typeof v !== 'string') return '';
  return [...v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();
}

// Tillatt antall sifre for ett spill.
function uidLength(game) {
  const l = game?.uidLength;
  return Array.isArray(l) && Number.isInteger(l[0]) && Number.isInteger(l[1]) && l[0] > 0 && l[0] <= l[1] ? l : UID_LENGTH;
}

// Feilmelding for en UID-tekst, eller null når den er gyldig. Tom tekst er gyldig (fjerner UID-en).
function uidError(game, text) {
  const t = typeof text === 'string' ? text.trim() : '';
  if (!t) return null;
  if (!/^\d+$/.test(t)) return 'Digits only';
  const [min, max] = uidLength(game);
  if (t.length < min || t.length > max) return min === max ? `${min} digits` : `${min}–${max} digits`;
  return null;
}

const eid = (v) => typeof v === 'string' && v.length > 0 && v.length <= 80;
const ownedBy = (owned, game, id) => Array.isArray(owned?.[game]) && owned[game].includes(id);

// Én figur { game, id } renset: bare figurer brukeren eier i et kjent spill, ellers null.
function cleanChar(c, gameIds, owned) {
  if (!plain(c) || !gameIds.includes(c.game) || !eid(c.id) || !ownedBy(owned, c.game, c.id)) return null;
  return { game: c.game, id: c.id };
}

// Lagrer profilen: ren funksjon, endrer ikke input. Ugyldige felt droppes (tomt navn, ukjent banner, figurer
// brukeren ikke eier, UID-er med feil lengde). Gir null når value ikke er et objekt.
// games: [{ id, uidLength? }] fra spill-registeret; owned: { spill: [figur-id] }.
function applyProfile(current, games, owned, value) {
  if (!plain(value) || !Array.isArray(games)) return null;
  const gameIds = games.map((g) => g.id);
  const favourites = [];
  const seen = new Set();
  for (const f of Array.isArray(value.favourites) ? value.favourites : []) {
    const c = cleanChar(f, gameIds, owned);
    const k = c && `${c.game}/${c.id}`;
    if (!c || seen.has(k)) continue;
    seen.add(k);
    if (favourites.length < FAVOURITES_MAX) favourites.push(c);
  }
  const uids = {};
  if (plain(value.uids)) {
    for (const g of games) {
      const t = typeof value.uids[g.id] === 'string' ? value.uids[g.id].trim() : '';
      if (t && !uidError(g, t)) uids[g.id] = t;
    }
  }
  return {
    ...(plain(current) ? current : {}),
    version: VERSION,
    name: cleanName(value.name),
    avatar: cleanChar(value.avatar, gameIds, owned),
    banner: gameIds.includes(value.banner) ? value.banner : null,
    favourites,
    uids,
  };
}

// Lagret profil fra en gammel eller manglende datafil: alltid et komplett objekt.
function readProfile(raw) {
  const p = plain(raw) ? raw : {};
  return {
    ...emptyProfile(),
    ...p,
    version: VERSION,
    favourites: Array.isArray(p.favourites) ? p.favourites : [],
    uids: plain(p.uids) ? p.uids : {},
  };
}

module.exports = { VERSION, NAME_MAX, FAVOURITES_MAX, UID_LENGTH, emptyProfile, cleanName, uidLength, uidError, applyProfile, readProfile };
