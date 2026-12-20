// Spillmoduler: data og hjelpere for spill som har egne faner ("features" i electron/games/).
// Delt UI (søk, bibliotek, spillsiden, statistikk) går gjennom disse funksjonene og importerer
// aldri et enkelt spill direkte. Nytt spill med karakterer = ny fil her + én linje i MODULES.
//
// En modul kan ha:
//   trackSwitch     true: Odds switches between the character and the Light Cone banner track (no wishlist target needed)
//   characters      [{ id, name, icon, element, rarity }]
//   find(id)        én karakter eller null
//   label(name)     kort visningsnavn ("Kamisato Ayaka" -> "Ayaka")
//   teams           { groups, tags } for Teams-fanen (se genshin.js): lagmoduser, resonansmerkelapper og sesonger
//   plan            { unit, perDay, weekdays, kinds, stepCost, finishDates, conversions? } for Plan-fanen (se genshin-plan.js); krever loadDetails
//   events          { currency, pull } for Event rewards-kortet (se genshin-events.js)
//   elements        [[navn, ikonnavn]], elementIcon(navn) og tone { navn: farge } for filtre og fordeling
//   codex           { regions, glossary, ost } fra <id>-codex.json (se src/codex.js); krever characters
//   goals           { templates(characters) -> [{ id, label, blurb, ids }] } game-specific goal templates (se genshin-goals.js)
//   records         { stats: [{ key, label, unit, value(build), piece?(relic) }] } for Hall of fame (se genshin-records.js, src/records.js); krever loadDetails
//   updateDay       { currency } kort navn på premiumvalutaen i Update day ("primos"); uten modul brukes pulls.currency
//   endgame         { modes, cycles } for Results. Next cycle readiness krever i tillegg loadDetails
//   bosses          { kinds, list } for Bosses and suggested teams (se genshin-bosses.js, src/bosses.js); world bosses and element advice, official sources only
//   roles           role keys and built level for the Gaps matrix
//   patchChanges    { updated, versions } fra <id>-patch-changes.json: offisielle endringer per versjon (src/patchChanges.js, electron/patchchanges.cjs); krever characters
//   targetPresets   { [karakter-id]: mål } forslag til byggemål (src/targets.js)
//   scan            { screens: { [leser-id]: etikett }, fields: { [felt]: etikett }, slots: { [plass]: etikett } } for Scanner › Health og Activity (se genshin-scan.js)
//   bond            { name, level, max, close, tab } bond level per character on the Characters bond page (see genshin-bond.js, src/friendship.js); krever loadDetails
//   portraits       true: Roster viser portrettkort som Genshin selv uten loadDetails (klikk = eid / ikke eid, høyreklikk = ønskeliste)
//   loadDetails()   valgfritt: lastes for rostertabellen (karakterdetaljer med build-id og settnavn)
import * as genshin from './genshin.js';
import * as hsr from './hsr.js';
import { EVENTS } from './genshin-events.js';
import { RECORDS } from './genshin-records.js';
import { ENDGAME } from './genshin-endgame.js';
import { ROLES } from './genshin-roles.js';
import { BOSSES } from './genshin-bosses.js';
import PATCH_CHANGES from '../data/genshin-patch-changes.json';
import TARGET_PRESETS from '../data/genshin-targets.json';
import { BOND as GENSHIN_BOND } from './genshin-bond.js';
import { GOALS } from './genshin-goals.js';
import { SCAN } from './genshin-scan.js';
import { PULLS as GENSHIN_PULLS } from './genshin-pulls.js';
import { ENDGAME as HSR_ENDGAME } from './hsr-endgame.js';
import { PULLS as HSR_PULLS } from './hsr-pulls.js';
import * as R from './registry.js';

import * as zzz from './zzz.js';
import { gear as zzzGear } from './zzz-gear.js';
import { gear as genshinGear } from './genshin-gear.js';

// The account store uses string keys. Keep the wiki's numeric IDs in the source catalog.
const agents = zzz.CHARACTERS.map(c => ({ ...c, id: String(c.id) }));
const MODULES = {
  zzz: { characters: agents, find: id => agents.find(c => c.id === id) ?? null, loadDetails: zzz.loadDetails, gear: zzzGear },
  hsr: {
    endgame: HSR_ENDGAME,
    characters: hsr.CHARACTERS,
    find: hsr.findCharacter,
    trackSwitch: true,
    portraits: true,
    label: hsr.shortName,
    elements: hsr.ELEMENTS,
    elementIcon: hsr.elementIcon,
  },
  genshin: {
    gear: genshinGear,
    characters: genshin.CHARACTERS,
    find: genshin.findCharacter,
    story: genshin.story,
    label: genshin.shortName,
    elements: genshin.ELEMENTS,
    elementIcon: genshin.elementIcon,
    tone: genshin.ELEMENT_TONE,
    teams: genshin.TEAMS,
    plan: genshin.PLAN,
    events: EVENTS,
    loadDetails: genshin.loadDetails,
    codex: genshin.CODEX,
    goals: GOALS,
    records: RECORDS,
    endgame: ENDGAME,
    bosses: BOSSES,
    targetPresets: TARGET_PRESETS,
    updateDay: { currency: 'primos' },
    roles: ROLES,
    patchChanges: PATCH_CHANGES,
    scan: SCAN,
    bond: GENSHIN_BOND,
  },
};

export const gameModule = (id) => MODULES[id] || null;
export const features = (game) => R.features(game, MODULES);
export const characterGroups = (games) => R.characterGroups(games, MODULES);
export const characterNames = (id) => R.characterNames(id, MODULES);

// Pull-kurver per spill for Odds (src/odds.js); spill uten oppføring får ingen odds.
const PULL_RATES = { genshin: GENSHIN_PULLS, hsr: HSR_PULLS };
export const pullRates = (id) => PULL_RATES[id] || null;
