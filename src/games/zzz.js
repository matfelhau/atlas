// HoYoWiki, English, 2026-12-19. Keep entry_page_id in both files. Never renumber or reuse ids.
// Agents https://wiki.hoyolab.com/pc/zzz/aggregate/8
// W-Engines https://wiki.hoyolab.com/pc/zzz/aggregate/11
// Bangboo https://wiki.hoyolab.com/pc/zzz/aggregate/15
// For 1092, 1241 and 1242 the rank comes from Attributes on /pc/zzz/entry/<id>.
export const CHARACTERS = [
  { id: 2, name: "Anby Demara", rarity: 4 },
  { id: 19, name: "Billy Kid", rarity: 4 },
  { id: 20, name: "Nicole Demara", rarity: 4 },
  { id: 21, name: "Nekomiya Mana", rarity: 5 },
  { id: 22, name: "Soldier 11", rarity: 5 },
  { id: 23, name: "Corin Wickes", rarity: 4 },
  { id: 24, name: "Anton Ivanov", rarity: 4 },
  { id: 25, name: "Ben Bigger", rarity: 4 },
  { id: 26, name: "Koleda Belobog", rarity: 5 },
  { id: 27, name: "Grace Howard", rarity: 5 },
  { id: 28, name: "Von Lycaon", rarity: 5 },
  { id: 29, name: "Ellen Joe", rarity: 5 },
  { id: 30, name: "Alexandrina Sebastiane", rarity: 5 },
  { id: 31, name: "Zhu Yuan", rarity: 5 },
  { id: 89, name: "Soukaku", rarity: 4 },
  { id: 125, name: "Luciana de Montefio", rarity: 4 },
  { id: 126, name: "Piper Wheel", rarity: 4 },
  { id: 350, name: "Qingyi", rarity: 5 },
  { id: 368, name: "Jane Doe", rarity: 5 },
  { id: 369, name: "Seth Lowell", rarity: 4 },
  { id: 381, name: "Caesar King", rarity: 5 },
  { id: 382, name: "Burnice White", rarity: 5 },
  { id: 529, name: "Tsukishiro Yanagi", rarity: 5 },
  { id: 530, name: "Lighter", rarity: 5 },
  { id: 537, name: "Hoshimi Miyabi", rarity: 5 },
  { id: 538, name: "Asaba Harumasa", rarity: 5 },
  { id: 588, name: "Astra Yao", rarity: 5 },
  { id: 589, name: "Evelyn Chevalier", rarity: 5 },
  { id: 618, name: "Soldier 0 - Anby", rarity: 5 },
  { id: 619, name: "Pulchra Fellini", rarity: 4 },
  { id: 620, name: "Trigger", rarity: 5 },
  { id: 626, name: "Vivian Banshee", rarity: 5 },
  { id: 707, name: "Hugo Vlad", rarity: 5 },
  { id: 750, name: "Ju Fufu", rarity: 5 },
  { id: 751, name: "Pan Yinhu", rarity: 4 },
  { id: 752, name: "Yixuan", rarity: 5 },
  { id: 837, name: "Ukinami Yuzuha", rarity: 5 },
  { id: 838, name: "Alice Thymefield", rarity: 5 },
  { id: 901, name: "Seed", rarity: 5 },
  { id: 902, name: "Orphie Magnusson & \"Magus\"", rarity: 5 },
  { id: 907, name: "Lucia", rarity: 5 },
  { id: 908, name: "Komano Manato", rarity: 4 },
  { id: 909, name: "Yidhari", rarity: 5 },
  { id: 932, name: "Dialyn", rarity: 5 },
  { id: 934, name: "Banyue", rarity: 5 },
  { id: 960, name: "Zhao", rarity: 5 },
  { id: 961, name: "Ye Shunguang", rarity: 5 },
  { id: 995, name: "Sunna", rarity: 5 },
  { id: 998, name: "Aria", rarity: 5 },
  { id: 1038, name: "Nangong Yu", rarity: 5 },
  { id: 1039, name: "Cissia", rarity: 5 },
  { id: 1072, name: "Promeia", rarity: 5 },
  { id: 1073, name: "Starlight - Billy", rarity: 5 },
  { id: 1082, name: "Pyrois", rarity: 5 },
  { id: 1084, name: "Velina Airgid", rarity: 5 },
  { id: 1085, name: "Norma Hollowell", rarity: 5 },
  { id: 1112, name: "Remielle Dan", rarity: 5 },
  { id: 1113, name: "Sigrid de L'Azur", rarity: 5 },
  { id: 1185, name: "Claret Flint", rarity: 5 },
  { id: 1186, name: "Roxy Ifrita Pryce", rarity: 5 },
  { id: 1201, name: "Phoenix Reffaella", rarity: 5 },
  { id: 1202, name: "Severian Lowell", rarity: 5 },
  { id: 1227, name: "Sunbringer", rarity: 5 },
  { id: 1228, name: "Kafka", rarity: 5 },
  { id: 1229, name: "Robin", rarity: 5 },
].sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name));

export function findCharacter(id) {
  return CHARACTERS.find(c => c.id === id || String(c.id) === id) || null;
}

let details;
export function loadDetails() {
  details ||= import('../data/zzz-details.json', { with: { type: 'json' } })
    .then(m => m.default)
    .catch(error => {
      details = null;
      throw error;
    });
  return details;
}
