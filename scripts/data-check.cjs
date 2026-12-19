#!/usr/bin/env node
// Ukentlig datasjekk for alle spill (se docs/ROUTINES.md).
//
//   npm run data:check                 rapport: patchdatoer, endgame-nullstillinger, bannere, events og HoYoWiki (HSR)
//   npm run data:check -- --refresh    hent bannere og events fra paimon.moe og skriv nye *-snapshot.json først
//   npm run data:check -- --offline    hopp over HoYoWiki-sjekken (ingen nettverk)
//   npm run data:check -- --strict     avslutt med kode 1 hvis noe må oppdateres (til CI eller skript)
//
// Patchdatoer og nullstillinger kan ikke hentes automatisk; dem oppdaterer rutinen for hånd i
// electron/games/<spill>.cjs ut fra offisielle kunngjøringer.

const fs = require('node:fs');
const path = require('node:path');
const games = require('../electron/games/index.cjs');
const Banners = require('../electron/banners.cjs');
const EventFeed = require('../electron/event-feed.cjs');
const { checkData, report, needsWork } = require('../electron/data-check.cjs');

const DIR = path.join(__dirname, '..', 'electron');
const BANNERS = path.join(DIR, 'banners-snapshot.json');
const EVENTS = path.join(DIR, 'events-snapshot.json');
const ENDGAME = path.join(__dirname, '..', 'src', 'data', 'genshin-endgame.json');

const patchChangesFile = (id) => path.join(__dirname, '..', 'src', 'data', `${id}-patch-changes.json`);
const read = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

async function text(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'atlas-data-check' } });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.text();
}

// Samme tolkning som appen gjør ved hver henting (electron/banners.cjs og event-feed.cjs).
async function refresh(now = Date.now()) {
  const b = await text(Banners.SOURCE);
  const list = Banners.parse(b, now);
  if (!list.length) throw new Error('No banners parsed; the source format may have changed.');
  const full = Banners.parse(b, now, Infinity);
  fs.writeFileSync(BANNERS, JSON.stringify({ genshin: list, last: Banners.lastRuns(full, now), runs: Banners.allRuns(full, now), updated: now }));
  const events = EventFeed.parse(await text(EventFeed.SOURCE), now);
  if (!events.length) throw new Error('No events parsed; the source format may have changed.');
  fs.writeFileSync(EVENTS, JSON.stringify({ genshin: events, updated: now }));
  console.log(`Refreshed ${list.length} banners and ${events.length} events.\n`);
}

// HoYoWiki → Star Rail → Characters (104). Read only, never overwrite stored ids.
async function checkHsr(characters, request = fetch) {
  const url = 'https://sg-wiki-api.hoyolab.com/hoyowiki/hsr/wapi/get_entry_page_list';
  const local = new Map(characters.map(c => [c.name, c]));
  const seen = new Set();
  const issues = [];
  const signal = AbortSignal.timeout(20000);
  for (let page = 1; ; page++) {
    const response = await request(url, {
      method: 'POST', signal,
      headers: {
        'Content-Type': 'application/json', 'x-rpc-language': 'en-us', 'x-rpc-wiki_app': 'hsr',
        Origin: 'https://wiki.hoyolab.com', Referer: 'https://wiki.hoyolab.com/',
      },
      body: JSON.stringify({ menu_id: '104', page_num: page, page_size: 30, filters: [], use_es: true }),
    });
    if (!response.ok) throw new Error('HoYoWiki HTTP ' + response.status);
    const { retcode, data } = await response.json();
    const total = Number(data?.total);
    if (retcode !== 0 || !Number.isSafeInteger(total) || !Array.isArray(data?.list) ||
        !data.list.length || seen.size + data.list.length > total) {
      throw new Error('Invalid or incomplete HoYoWiki page ' + page);
    }
    for (const { name, filter_values: fields } of data.list) {
      const rarity = fields?.character_rarity?.values?.[0];
      const element = fields?.character_combat_type?.values?.[0];
      const path = fields?.character_paths?.values?.[0];
      if (!name?.trim() || seen.has(name) || !rarity || !element) throw new Error('Invalid HoYoWiki character on page ' + page);
      seen.add(name);
      const current = local.get(name);
      if (!current) issues.push('New character: ' + name);
      else if (rarity !== current.rarity + '-Star' || element !== current.element ||
               (path || 'To Be Announced') !== current.path) issues.push('Check character details: ' + name);
    }
    if (seen.size === total) break;
  }
  for (const name of local.keys()) if (!seen.has(name)) issues.push('Missing from HoYoWiki: ' + name);
  return issues;
}

async function main() {
  const { checkQuests } = require('../electron/story.cjs');
  checkQuests(require('../src/data/genshin-story.json').quests, require('../src/data/genshin-characters.json'));
  const args = process.argv.slice(2);
  if (args.includes('--refresh')) await refresh();
  const findings = checkData({ games, banners: read(BANNERS), events: read(EVENTS), endgame: read(ENDGAME), bosses: require('../src/data/genshin-bosses.json'), elementNames: require('../src/data/genshin-elements.json'), weeklyIds: Object.values(require('../src/data/genshin-details.json').materials || {}).map((m) => m?.boss?.id).filter(Boolean), patchChanges: Object.fromEntries(games.filter((g) => g.features?.includes('patch-changes')).map((g) => [g.id, read(patchChangesFile(g.id))])) });
  process.stdout.write(report(findings) + '\n');
  const { characters } = require('../src/data/hsr-characters.json');
  const issues = args.includes('--offline') ? [] : await checkHsr(characters).catch(e => ['HoYoWiki check failed: ' + e.message]);
  console.log('Star Rail characters: ' + (args.includes('--offline') ? 'HoYoWiki check skipped (offline).' : issues.length ? issues.join('\n') : characters.length + ' match HoYoWiki.'));
  if (args.includes('--strict') && (needsWork(findings) || issues.length)) process.exitCode = 1;
}

module.exports = { checkHsr };

if (require.main === module) main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
