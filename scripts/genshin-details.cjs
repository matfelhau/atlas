// Lager src/data/genshin-details.json: profil, talents, constellations, materialer, våpen og
// relic-sett for Genshin-karakterene. Kjøres for hånd når nye karakterer kommer:
//
//   npm i --no-save genshin-db@latest
//   node scripts/genshin-details.cjs
//
// Helt nye karakterer finnes ofte i Enka før genshin-db er oppdatert. De får da en enkel
// oppføring fra Enka alene (id, talent- og constellation-ikoner), så skanneren og
// karaktersiden kjenner dem igjen. Talent- og constellation-tekster kommer når skriptet
// kjøres på nytt med en genshin-db som har dem.
//
// Kilder: npm-pakken genshin-db (tekst og tall) og Enka sin characters.json på GitHub
// (rekkefølgen på talentene, ikonnavn og hvilke constellations som gir ekstra talentnivåer).
const fs = require('fs');
const path = require('path');

const ENKA = 'https://raw.githubusercontent.com/EnkaNetwork/API-docs/master/store/gi/avatars.json';
const OURS = require('../src/data/genshin-characters.json');
const OUT = path.join(__dirname, '../src/data/genshin-details.json');

// Bare de første nivåene trengs (10 + 3 fra constellations), og 4 gjeldende siffer holder.
const LEVELS = 13;
const num = (v) => +(+v).toPrecision(4);
const clean = (s) => String(s || '').replace(/\r/g, '').trim();
// "/ui/Skill_A_03.png" -> "Skill_A_03"
const bare = (s) => (s ? String(s).replace(/^\/ui\//, '').replace(/\.png$/, '') : null);
const items = (list) => (list || []).map((x) => [x.id, x.count]);

// Oppføring for en karakter genshin-db ikke har ennå, laget fra Enka sin avatars.json.
// Enka-nøkkelen finnes via sideikonet: "UI_AvatarIcon_Side_Anastasya" -> "anastasya", som
// sammenlignes med bildet vårt ("anastasya.png" fra paimon.moe eller "UI_AvatarIcon_Mitya.png").
function fromEnka(ours, enka) {
  const icon = ours.remote.split('/').pop().replace('.png', '').replace(/^UI_AvatarIcon_/, '').toLowerCase();
  const key = Object.keys(enka).find((k) => !k.includes('-')
    && String(enka[k].SideIconName || '').replace(/^.*UI_AvatarIcon_Side_/, '').replace(/\.png$/, '').toLowerCase() === icon);
  if (!key) return null;
  const e = enka[key];
  const name = String(e.SideIconName).replace(/^.*UI_AvatarIcon_Side_/, '').replace(/\.png$/, '');
  return {
    enka: +key,
    basic: true, // bare det Enka har: ingen tekster, talents eller constellations ennå
    title: null, description: '', birthday: null, region: null, affiliation: null,
    constellation: null, consArt: `Eff_UI_Talent_${name}`, version: null, cv: { english: null, japanese: null }, splash: null,
    skillOrder: e.SkillOrder || [],
    proud: e.ProudMap || {},
    talents: [],
    passives: [],
    cons: [],
    costs: { talent: {}, ascend: {} },
  };
}

// Ukentlig boss for et materiale (Weekly bosses, idé 117). genshin-db merker ukesboss-materialer
// med kilden "… Challenge Reward", og bossen er den ene fienden av typen BOSS som har materialet i
// rewardPreview. Vanlige boss-materialer ("Dropped by …") og uklare treff gir null: da viser appen
// "Source unknown" i stedet for å gjette.
function bossIndex(enemies) {
  const byItem = new Map();
  for (const e of enemies || []) {
    if (!e || e.enemyType !== 'BOSS') continue;
    for (const r of e.rewardPreview || []) {
      const k = String(r.id);
      if (!byItem.has(k)) byItem.set(k, []);
      if (!byItem.get(k).some((b) => b.id === String(e.id))) byItem.get(k).push({ id: String(e.id), name: e.name });
    }
  }
  return byItem;
}

function weeklyBoss(material, index) {
  if (!material || !(material.sources || []).some((src) => /challenge reward/i.test(src))) return null;
  const found = index.get(String(material.id)) || [];
  return found.length === 1 ? found[0] : null;
}

async function main() {
  const g = require('genshin-db');
  const enka = await (await fetch(ENKA)).json();
  const names = g.characters('names', { matchCategories: true });
  const all = names.map((n) => g.characters(n)).filter((c) => c && c.images);
  const byIcon = new Map(all.map((c) => [c.images.filename_icon, c]));
  const materials = {};
  const useItems = (list) => list.forEach(([id]) => { materials[id] = true; });

  const characters = {};
  for (const ours of OURS) {
    const icon = ours.remote.split('/').pop().replace('.png', '');
    const c = byIcon.get(icon);
    const id = ours.name.includes('(') ? 'traveler' : ours.id;
    if (characters[id]) continue;
    if (!c) {
      const basic = fromEnka(ours, enka);
      if (basic) characters[id] = basic;
      continue;
    }
    const e = enka[String(c.id)] || enka[Object.keys(enka).find((k) => k.startsWith(String(c.id)))] || {};
    const t = g.talents(c.name);
    const k = g.constellations(c.name);
    const talent = (x) => ({
      name: x.name,
      desc: clean(x.description),
      // Etiketter som "1-Hit DMG|{param1:F1P}" og verdiene per nivå. Like verdier på alle nivåer lagres som ett tall.
      labels: x.attributes?.labels || [],
      params: Object.fromEntries(Object.entries(x.attributes?.parameters || {}).map(([p, v]) => {
        const list = v.slice(0, LEVELS).map(num);
        return [p, list.every((y) => y === list[0]) ? list[0] : list];
      })),
    });
    const tcosts = {};
    for (const [lvl, list] of Object.entries(t?.costs || {})) { tcosts[lvl] = items(list); useItems(tcosts[lvl]); }
    const acosts = {};
    for (const [lvl, list] of Object.entries(c.costs || {})) { acosts[lvl] = items(list); useItems(acosts[lvl]); }
    characters[id] = {
      enka: c.id,
      // Reisende finnes som Aether (10000005) og Lumine (10000007) i Enka.
      ...(id === 'traveler' ? { alt: [10000005, 10000007] } : {}),
      title: c.title || null,
      description: clean(c.description),
      birthday: c.birthday || null,
      region: c.region || null,
      affiliation: c.affiliation || null,
      constellation: c.constellation || null,
      consArt: k?.images?.filename_constellation || null, // stjernebildet, som i Constellation-fanen i spillet
      version: c.version || null,
      cv: { english: c.cv?.english || null, japanese: c.cv?.japanese || null },
      splash: c.images.filename_gachaSplash || null,
      skillOrder: e.SkillOrder || [],
      proud: e.ProudMap || {},
      talents: t && id !== 'traveler' ? [
        { ...talent(t.combat1), icon: bare(e.Skills?.[e.SkillOrder?.[0]]) || t.images?.filename_combat1 || null },
        { ...talent(t.combat2), icon: bare(e.Skills?.[e.SkillOrder?.[1]]) || t.images?.filename_combat2 || null },
        { ...talent(t.combat3), icon: bare(e.Skills?.[e.SkillOrder?.[2]]) || t.images?.filename_combat3 || null },
      ] : [],
      passives: t && id !== 'traveler' ? ['passive1', 'passive2', 'passive3', 'passive4']
        .filter((p) => t[p]).map((p) => ({ name: t[p].name, desc: clean(t[p].description), icon: t.images?.['filename_' + p] || null })) : [],
      cons: k && id !== 'traveler' ? [1, 2, 3, 4, 5, 6].map((i) => ({ name: k['c' + i].name, desc: clean(k['c' + i].description), icon: bare((e.Consts || [])[i - 1]) || k.images?.['filename_c' + i] || null })) : [],
      costs: { talent: tcosts, ascend: acosts },
    };
  }

  const bosses = bossIndex(g.enemies('names', { matchCategories: true }).map((n) => g.enemies(n)));
  const mats = {};
  for (const id of Object.keys(materials)) {
    const m = g.materials(id, { queryLanguages: ['English'], matchAliases: false }) || findMaterial(id);
    if (!m) continue;
    mats[id] = { name: m.name, icon: m.images?.filename_icon || null, days: m.daysOfWeek || [] };
    const boss = weeklyBoss(m, bosses);
    if (boss) mats[id].boss = boss;
  }

  const weapons = {};
  for (const n of g.weapons('names', { matchCategories: true })) {
    const w = g.weapons(n);
    if (w) weapons[w.id] = { name: w.name, rarity: w.rarity, icon: w.images?.filename_icon || null };
  }

  const sets = {};
  for (const n of g.artifacts('names', { matchCategories: true })) {
    const a = g.artifacts(n);
    if (a) sets[a.id] = { name: a.name, two: a.effect2Pc || null, four: a.effect4Pc || null };
  }

  fs.writeFileSync(OUT, JSON.stringify({ characters, materials: mats, weapons, sets }));
  console.log(`${Object.keys(characters).length} characters, ${Object.keys(mats).length} materials, ${Object.keys(weapons).length} weapons, ${Object.keys(sets).length} sets -> ${path.relative(process.cwd(), OUT)} (${Math.round(fs.statSync(OUT).size / 1024)} KB)`);
}

let matIndex = null;
function findMaterial(id) {
  const g = require('genshin-db');
  if (!matIndex) {
    matIndex = new Map();
    for (const n of g.materials('names', { matchCategories: true })) {
      const m = g.materials(n);
      if (m) matIndex.set(String(m.id), m);
    }
  }
  return matIndex.get(String(id));
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });

module.exports = { fromEnka, bossIndex, weeklyBoss };
