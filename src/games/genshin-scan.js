// Scanner labels for Genshin (shown in Scanner › Health and Activity): the readers, the fields they change and the piece slots.
// Used through gameModule('genshin').scan. Another game adds its own `scan` in src/games/index.js when its readers are confirmed.
export const SCAN = {
  screens: { attributes: 'Attributes', weapon: 'Weapon', artifact: 'Artifact', sets: 'Sets', talents: 'Talents', constellation: 'Constellation', bag: 'Bag', endgame: 'Endgame result', daily: 'Daily screens', progress: 'Achievements and map', inventory: 'Artifact inventory', rewards: 'Domain rewards' },
  fields: {
    level: 'Level', ascension: 'Ascension', cons: 'Constellation', talents: 'Talents', sets: 'Artifact sets', stats: 'Stats',
    relic: 'Artifact', 'weapon.id': 'Weapon', 'weapon.level': 'Weapon level', 'weapon.refinement': 'Refinement',
  },
  slots: { flower: 'Flower', plume: 'Plume', sands: 'Sands', goblet: 'Goblet', circlet: 'Circlet' },
};
