#!/usr/bin/env node
// Ukentlig datasjekk for alle spill (se docs/ROUTINES.md).
//
//   npm run data:check                 rapport: patchdatoer, endgame-nullstillinger, banner- og event-kopier
//   npm run data:check -- --refresh    hent bannere og events fra paimon.moe og skriv nye *-snapshot.json først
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

async function main() {
  const { checkQuests } = require('../electron/story.cjs');
  checkQuests(require('../src/data/genshin-story.json').quests, require('../src/data/genshin-characters.json'));
  const args = process.argv.slice(2);
  if (args.includes('--refresh')) await refresh();
  const findings = checkData({ games, banners: read(BANNERS), events: read(EVENTS), endgame: read(ENDGAME), bosses: require('../src/data/genshin-bosses.json'), weeklyIds: Object.values(require('../src/data/genshin-details.json').materials || {}).map((m) => m?.boss?.id).filter(Boolean), patchChanges: Object.fromEntries(games.filter((g) => g.features?.includes('patch-changes')).map((g) => [g.id, read(patchChangesFile(g.id))])) });
  process.stdout.write(report(findings) + '\n');
  if (args.includes('--strict') && needsWork(findings)) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
