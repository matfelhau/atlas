// Delt mellom main.cjs (settings.cjs) og rendereren (src/privacy.js): lokal personvernmodell (idé 54).
// Per ting velger brukeren hvem som kan se den: 'nobody' | 'groups' | 'friends'. Standard er nobody for alt.
// Ingenting sendes noe sted; dette er bare valgene, klare for den dagen innlogging finnes.
const ITEMS = ['status', 'playtime', 'roster', 'uid'];
const LEVELS = ['nobody', 'groups', 'friends'];
const DEFAULT_LEVEL = 'nobody';

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const levelOk = (v) => LEVELS.includes(v);
const itemOk = (k) => ITEMS.includes(k);

const defaultPrivacy = () => Object.fromEntries(ITEMS.map((i) => [i, DEFAULT_LEVEL]));

// Gyldig = nøyaktig de fire tingene, hver med et kjent nivå.
const privacyOk = (v) => isObj(v) && Object.keys(v).length === ITEMS.length && ITEMS.every((i) => levelOk(v[i]));

// Alltid et komplett objekt: manglende eller ugyldige ting får standard (nobody), ukjente nøkler droppes.
function normalize(v) {
  const src = isObj(v) ? v : {};
  return Object.fromEntries(ITEMS.map((i) => [i, Object.hasOwn(src, i) && levelOk(src[i]) ? src[i] : DEFAULT_LEVEL]));
}

// Ny samling med én ting endret. null ved ugyldig ting eller nivå (ingenting skal lagres).
function withLevel(privacy, item, level) {
  if (!itemOk(item) || !levelOk(level)) return null;
  return { ...normalize(privacy), [item]: level };
}

const SETTINGS = {
  defaults: { privacy: defaultPrivacy() },
  valid: { privacy: privacyOk },
};

module.exports = { ITEMS, LEVELS, DEFAULT_LEVEL, defaultPrivacy, privacyOk, normalize, withLevel, levelOk, itemOk, SETTINGS };
