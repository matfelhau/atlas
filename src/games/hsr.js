import data from '../data/hsr-characters.json' with { type: 'json' };

export const CHARACTERS = [...data.characters].sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name));
export const findCharacter = (id) => CHARACTERS.find(c => c.id === id) || null;
