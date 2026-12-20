// Henter portretter og elementikoner for Star Rail-figurene til public/hsr/ og skriver
// icon-feltet i src/data/hsr-characters.json. Kjøres for hånd når nye figurer kommer:
//
//   node scripts/hsr-icons.cjs
//
// Kilde: Mar-7th/StarRailRes på GitHub (spillets egne ikoner). Navnene der matches mot
// HoYoWiki-navnene våre (electron/hsr-icons.cjs). Figurer som ikke finnes der ennå beholder
// icon: null og vises med forbokstav på kortet. Portrettene ble etterpå krympet til 256 farger
// (PIL quantize, ca. 30 kB hver) som Genshin-portrettene.
const fs = require('fs');
const path = require('path');
const { matchIcons, ELEMENT_FILES } = require('../electron/hsr-icons.cjs');

const BASE = 'https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/';
const FILE = path.join(__dirname, '../src/data/hsr-characters.json');
const OUT = path.join(__dirname, '../public/hsr');

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + ' HTTP ' + res.status);
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const found = matchIcons(data.characters, JSON.parse(await get(BASE + 'index_new/en/characters.json')));
  fs.mkdirSync(path.join(OUT, 'avatars'), { recursive: true });
  fs.mkdirSync(path.join(OUT, 'elements'), { recursive: true });
  for (const c of data.characters) {
    const src = found[c.id];
    if (!src) { c.icon = null; console.log('No icon yet: ' + c.name.trim()); continue; }
    fs.writeFileSync(path.join(OUT, 'avatars', c.id + '.png'), await get(BASE + src));
    c.icon = 'hsr/avatars/' + c.id + '.png';
  }
  for (const [ours, theirs] of Object.entries(ELEMENT_FILES)) {
    fs.writeFileSync(path.join(OUT, 'elements', ours + '.png'), await get(BASE + 'icon/element/' + theirs + '.png'));
  }
  // Samme format som før: én figur per linje.
  const rows = data.characters.map((c) => '    ' + JSON.stringify(c)).join(',\n');
  fs.writeFileSync(FILE, `{\n  "updated": ${JSON.stringify(data.updated)},\n  "source": ${JSON.stringify(data.source)},\n  "characters": [\n${rows}\n  ]\n}\n`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
