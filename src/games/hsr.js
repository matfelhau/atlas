import data from '../data/hsr-characters.json' with { type: 'json' };

// Data freshness (spec 195): the in-game screen that refreshes each number.
export const freshness = { stamina: 'the phone menu', wallet: 'Warp Records', builds: 'a character screen' };

export const CHARACTERS = [...data.characters].sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name));
export const findCharacter = (id) => CHARACTERS.find(c => c.id === id) || null;

// Elementer i samme rekkefølge som i spillet; ikonene ligger i public/hsr/elements/ (scripts/hsr-icons.cjs).
export const ELEMENTS = [['Physical'], ['Fire'], ['Ice'], ['Lightning'], ['Wind'], ['Quantum'], ['Imaginary']];
const NAMES = new Set(ELEMENTS.map(([e]) => e));
export const elementIcon = (e) => (NAMES.has(e) ? `hsr/elements/${e}.png` : null);

// HoYoWiki-navnene har av og til mellomrom bak og hardt mellomrom inni; kortet viser dem ryddet.
export const shortName = (n) => String(n).replace(/\s+/g, ' ').trim();
