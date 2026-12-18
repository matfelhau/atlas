import data from '../data/genshin-roles.json' with { type: 'json' };

// https://www.prydwen.gg/genshin-impact/tier-list and individual character guides.
// On-field damage, off-field damage, utility and healing/shielding. No tier ratings.
export const ROLES = {
  list: [['main-dps', 'Main DPS'], ['sub-dps', 'Sub DPS'], ['support', 'Support'], ['sustain', 'Healer or shield']],
  builtLevel: 80,
  updated: data.updated,
  source: data.source,
  of: id => Object.hasOwn(data.roles, id) ? data.roles[id] : [],
};
