// Genshin-builds fra Enka.Network: level, constellations, talents, våpen, relics og stats for
// karakterene spilleren har i showcase i spillet. Hentes når UID settes eller brukeren trykker
// Refresh, aldri oftere enn Enka sin ttl. Siste gode svar lagres som enka.json i datamappen.
const fs = require('fs');
const path = require('path');

const API = 'https://enka.network/api/uid/';
const AGENT = 'Atlas desktop app';
const MIN_WAIT = 60 * 1000;

const validUid = (uid) => typeof uid === 'string' && /^\d{9,10}$/.test(uid);

const SLOTS = { EQUIP_BRACER: 'flower', EQUIP_NECKLACE: 'plume', EQUIP_SHOES: 'sands', EQUIP_RING: 'goblet', EQUIP_DRESS: 'circlet' };
const ORDER = ['flower', 'plume', 'sands', 'goblet', 'circlet'];
// Kampverdier vi viser. 40–46 er elementskade (Enka sin rekkefølge).
const FIGHT = { 2000: 'hp', 2001: 'atk', 2002: 'def', 28: 'em', 20: 'cr', 22: 'cd', 23: 'er', 26: 'heal', 30: 'physical',
  40: 'pyro', 41: 'electro', 42: 'hydro', 43: 'dendro', 44: 'anemo', 45: 'geo', 46: 'cryo' };

const n = (v) => (Number.isFinite(+v) ? +v : 0);
const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

function relic(e) {
  const f = e.flat || {};
  const slot = SLOTS[f.equipType];
  if (!slot) return null;
  const set = /UI_RelicIcon_(\d+)_/.exec(f.icon || '');
  const main = f.reliquaryMainstat || {};
  return {
    slot,
    set: set ? +set[1] : null,
    icon: f.icon || null,
    rarity: n(f.rankLevel),
    level: Math.max(0, n(e.reliquary?.level) - 1),
    main: { prop: main.mainPropId || null, value: round(n(main.statValue ?? main.propValue)) },
    subs: (f.reliquarySubstats || []).map((s) => ({ prop: s.appendPropId, value: round(n(s.statValue ?? s.propValue)) })),
  };
}

function weapon(e) {
  const f = e.flat || {};
  const stats = f.weaponStats || [];
  const base = stats.find((s) => s.appendPropId === 'FIGHT_PROP_BASE_ATTACK');
  const sub = stats.find((s) => s.appendPropId !== 'FIGHT_PROP_BASE_ATTACK');
  const affix = Object.values(e.weapon?.affixMap || {})[0];
  return {
    id: e.itemId,
    icon: f.icon || null,
    rarity: n(f.rankLevel),
    level: n(e.weapon?.level),
    refinement: n(affix) + 1,
    baseAtk: Math.round(n(base?.statValue ?? base?.propValue)),
    sub: sub ? { prop: sub.appendPropId, value: round(n(sub.statValue ?? sub.propValue)) } : null,
  };
}

// skillOrder: Enka sine talent-id-er i rekkefølgen normal, skill, burst. proud: talent-id -> gruppe
// for ekstra nivåer fra constellations. Begge ligger i genshin-details.json per karakter.
function avatar(a) {
  const props = a.propMap || {};
  const fight = {};
  for (const [id, key] of Object.entries(FIGHT)) {
    const v = n(a.fightPropMap?.[id]);
    fight[key] = ['hp', 'atk', 'def', 'em'].includes(key) ? Math.round(v) : round(v * 100);
  }
  const equips = a.equipList || [];
  const w = equips.find((e) => e.flat?.itemType === 'ITEM_WEAPON');
  return {
    id: a.avatarId,
    level: n(props[4001]?.val),
    ascension: n(props[1002]?.val),
    cons: (a.talentIdList || []).length,
    friendship: n(a.fetterInfo?.expLevel),
    skills: Object.fromEntries(Object.entries(a.skillLevelMap || {}).map(([k, v]) => [k, n(v)])),
    extra: Object.fromEntries(Object.entries(a.proudSkillExtraLevelMap || {}).map(([k, v]) => [k, n(v)])),
    weapon: w ? weapon(w) : null,
    relics: equips.map((e) => (e.flat?.itemType === 'ITEM_RELIQUARY' ? relic(e) : null)).filter(Boolean)
      .sort((x, y) => ORDER.indexOf(x.slot) - ORDER.indexOf(y.slot)),
    stats: fight,
  };
}

// Svaret fra /api/uid/<uid>/ -> { uid, nickname, chars: { avatarId: build } }.
function parse(json, uid) {
  if (!json || typeof json !== 'object') return null;
  const chars = {};
  for (const a of Array.isArray(json.avatarInfoList) ? json.avatarInfoList : []) {
    if (a && a.avatarId) chars[a.avatarId] = avatar(a);
  }
  return { uid, nickname: json.playerInfo?.nickname || null, chars };
}

const ERRORS = { 400: 'Wrong UID', 404: 'Player not found', 424: 'Game maintenance, try later', 429: 'Enka is busy, try later' };

class Enka {
  // fetcher: (url, opts) => Promise<Response>, i appen Electron sin net.fetch.
  constructor(dir, fetcher, onChange) {
    this.file = path.join(dir, 'enka.json');
    this.fetcher = fetcher;
    this.onChange = onChange;
    this.data = Enka.read(this.file);
    this.next = 0;
    this.busy = false;
    this.current = null;
    this.pending = null;
    this.done = null;
    this.error = null;
  }

  static read(file) {
    try {
      const d = JSON.parse(fs.readFileSync(file, 'utf8'));
      return d && d.chars && typeof d.chars === 'object' ? d : null;
    } catch {
      return null;
    }
  }

  // Det rendereren får se. Svar for en annen UID enn den som er valgt vises ikke.
  view(uid) {
    const d = this.data && this.data.uid === uid ? this.data : null;
    return { uid: uid || null, updated: d?.updated || 0, chars: d?.chars || {}, error: this.errorUid === uid ? this.error : null, busy: this.busy };
  }

  // Med egen User-Agent, slik Enka ber om. Avviser nettlaget headeren, prøves det uten.
  async get(url) {
    try {
      return await this.fetcher(url, { headers: { 'User-Agent': AGENT } });
    } catch {
      return this.fetcher(url, {});
    }
  }

  async refresh(uid, now = Date.now()) {
    if (!validUid(uid)) return false;
    // En ny UID mens en henting pågår: hent den når den nåværende er ferdig.
    if (this.busy) { if (uid !== this.current) this.pending = uid; return false; }
    if (this.data?.uid === uid && now < this.next) return false;
    this.current = uid;
    this.busy = true;
    this.error = null;
    this.errorUid = uid;
    this.onChange?.();
    try {
      const res = await this.get(API + uid + '/');
      if (!res.ok) {
        this.error = ERRORS[res.status] || 'Could not reach Enka';
        this.next = now + MIN_WAIT;
        return false;
      }
      const json = await res.json();
      const parsed = parse(json, uid);
      if (!parsed) { this.error = 'Could not read Enka'; return false; }
      this.next = now + Math.max(MIN_WAIT, n(json.ttl) * 1000);
      if (!Object.keys(parsed.chars).length) {
        this.error = 'No characters shown on Enka';
        // Et tomt svar (showcase skjult en stund) skal ikke slette builds vi allerede har for samme UID.
        if (this.data?.uid === uid) return false;
      }
      this.data = { ...parsed, updated: now };
      const tmp = this.file + '.tmp';
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(tmp, JSON.stringify(this.data));
      fs.renameSync(tmp, this.file);
      return true;
    } catch {
      this.error = 'Could not reach Enka';
      this.next = now + MIN_WAIT;
      return false;
    } finally {
      this.busy = false;
      this.current = null;
      this.onChange?.();
      const next = this.pending;
      this.pending = null;
      if (next && next !== uid) this.done = this.refresh(next);
    }
  }
}

module.exports = Enka;
module.exports.parse = parse;
module.exports.validUid = validUid;
module.exports.API = API;
