const { app, powerMonitor, session, BrowserWindow, Tray, globalShortcut, Menu, ipcMain, nativeImage, shell, Notification, dialog, net, desktopCapturer, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const { registerGallery } = require('./gallery-ipc.cjs');
const os = require('os');
const Store = require('./store.cjs');
const Tracker = require('./tracker.cjs');
const Round = require('./round.cjs');
const SessionMerge = require('./sessionmerge.cjs');
const builtIn = require('./games/index.cjs');
const CustomGames = require('./customgames.cjs');
const Installed = require('./installed.cjs');
let games = builtIn; // innebygde spill, så brukerens egne (rebuildGames)
const Capture = require('./capture.cjs');
const settings = require('./settings.cjs');
const Startup = require('./startup.cjs');
const demo = require('./demo.cjs');
const ModeRuns = require('./moderuns.cjs');
const Ranks = require('./ranks.cjs');
const Updater = require('./updater.cjs');
const preview = require('./preview.cjs');
const Banners = require('./banners.cjs');
const EventFeed = require('./event-feed.cjs');
const Events = require('./events.cjs');
const EventLog = require('./eventlog.cjs');
const { registerEvents } = require('./events-ipc.cjs');
const Scanner = require('./scanner.cjs');
const Scan = require('./scan/index.cjs');
const Genshin = require('./scan/genshin.cjs');
const Scanned = require('./scanned.cjs');
const Builds = require('./builds.cjs');
const History = require('./history.cjs');
const { applyPlan } = require('./plan.cjs');
const { applyObtained } = require('./obtained.cjs');
const { applyPulls } = require('./pulls.cjs');
const { applyJournal } = require('./journal.cjs');
const Away = require('./away.cjs');
const TrackRules = require('./trackrules.cjs');
const { applyVersionNote } = require('./versionNotes.cjs');
const Teams = require('./teams.cjs');
const Loadouts = require('./loadouts.cjs');
const Checklist = require('./checklist.cjs');
const WeeklyCaps = require('./weeklycaps.cjs');
const GameProgress = require('./gameprogress.cjs');
const progressRegions = require('../src/games/genshin-codex.json').regions;
const progressGames = games.filter(g => g.features.includes('achievements')).map(g => g.id);
const kindIdsOf = id => (games.find(g => g.id === id)?.exploration?.kinds || []).map(k => k.id);
const areaGames = games.filter(g => kindIdsOf(g.id).length).map(g => g.id);
const SessionPlan = require('./sessionplan.cjs');
const HomeJournal = require('./homejournal.cjs');
const UpdateDay = require('./updateday.cjs');
const Livestream = require('./livestream.cjs');
const SeasonBoard = require('./seasonboard.cjs');
const Targets = require('./targets.cjs');
const Stamina = require('./stamina.cjs');
const ResinLog = require('./resinlog.cjs');
const Profile = require('./profile.cjs');
const Pins = require('./pins.cjs');
const Visit = require('./visit.cjs');
const Notify = require('./notify.cjs');
const Inbox = require('./inbox.cjs');
const TrayPanel = require('./tray-panel.cjs');
const { applySavings } = require('./savings.cjs');
const { applySpending } = require('./spending.cjs');
const seasons = require('./seasons.cjs').seasonState();
const drops = require('./doubledrops.cjs').createState();
const { applyGoals, applyResolutions } = require('./goals.cjs');
const Story = require('./story.cjs');
const storyQuests = require('../src/data/genshin-story.json').quests;
const storyGames = builtIn.filter(g => g.features.includes('story')).map(g => g.id);
const WeeklyBosses = require('./weeklybosses.cjs');
const CharNotes = require('./charnotes.cjs');
const knownCharacters = Object.fromEntries(builtIn.filter(g => g.features?.includes('characters')).map(g => {
  const raw = require(`../src/data/${g.id}-characters.json`);
  const chars = g.id === 'genshin' ? require('./genshin-roster.cjs')(raw) : raw.characters ?? raw;
  return [g.id, new Set(chars.map(c => c.id))];
}));
const Gear = require('./gear.cjs');
const Bag = require('./bag.cjs');
const EndgameLog = require('./endgame-log.cjs');
const Daily = require('./daily-read.cjs');
const Dex = require('./dex.cjs');
const ScanHud = require('./scan/genshin-hud.cjs');
const Breaks = require('./breaks.cjs');
const GameIds = require('./gameids.cjs');
const breakIds = () => GameIds.ids(games); // fra den gjeldende spillisten, også egne spill lagt til etter oppstart
const Played = require('./played.cjs');
const Shelf = require('./shelf.cjs');
const Welcome = require('./welcome.cjs');
const Realm = require('./realm.cjs');
const Cooldowns = require('./cooldowns.cjs');
const Passes = require('./passes.cjs');
const Servers = require('./servers.cjs');
let samplePasses = null;
const Checkin = require('./checkin.cjs');
const ScanLog = require('./scanlog.cjs');
const Review = require('./review.cjs');
const ValueHist = require('./valuehist.cjs');
const WalletLog = require('./walletlog.cjs');
const Transfer = require('./transfer.cjs');
const Backup = require('./backup.cjs');
const Storage = require('./storage.cjs');
const CharNames = require('./charnames.cjs');
const { isSafeExternal } = require('./links.cjs');
const ErrorLog = require('./errorlog.cjs');

const SHOT = process.argv.includes('--shot');
const HIDDEN = process.argv.includes('--hidden');
const DIST = path.join(__dirname, '..', 'dist');
// Atlas Preview har en blågrønn stjerne, så den er lett å skille fra Atlas i oppgavelinjen.
const ICON = preview.isPreview(app.getVersion()) ? '-preview' : '';

if (SHOT) app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-shot-')));
else if (!app.requestSingleInstanceLock()) app.quit();

let win = null;
let tray = null;
let panel = null; // lite tray-panel (#/tray)
let store;
let tracker;
let round = null; // Daily round (idé 147): bare i minnet, borte etter omstart (electron/round.cjs)
let progressPreview = null;
const areasPreview = {}; // demo districts per game after a transient remove (#71)
let demoSessions = null;
let demoIdle = null; // demo.idle(demoSessions), bare i minnet
let storyEdited = false;
let updater = null;
let banners = null;
let eventFeed = null;
let scanner = null; // the first layout's scanner (Genshin): manual values, review and backup go through it
const scanners = {}; // one Scanner per layout whose game is installed, by game id
let history = null;
let notifyTimer = null;
let backupTimer = null;
let backups = []; // Backup.list(), oppdateres når en backup lages eller gjenopprettes
let pending = new Map(); // holdte varsler (nøkkel -> hendelse), i minnet; avledede hendelser kommer tilbake av seg selv
let errors = null; // lokal feil- og krasjlogg (errors.json), se electron/errorlog.cjs
const logError = (kind, err, where = '') => {
  console.error(kind, where, err);
  try { ErrorLog.logAndNotify(errors, pushSoon, kind, err, where); } catch { /* loggen må aldri krasje appen */ }
};
// Én state-push 2 sekunder etter en ny feil; feil i mellomtiden deler den (footerens feilteller).
let errorPush = null;
function pushSoon() {
  if (errorPush) return;
  errorPush = setTimeout(() => { errorPush = null; try { push(); } catch { /* ignorer */ } }, 2000);
}
process.on('uncaughtException', (e) => logError('main', e));
process.on('unhandledRejection', (e) => logError('promise', e, 'main'));
const STARTED = Date.now(); // økter som sluttet før appstart varsles ikke

// Legger ferdige events i arkivet (Version recap). Kalles ved oppstart, når feeden oppdateres og når brukeren endrer events.
// Lagrer bare når noe endret seg; skjermbilder og tester rører ikke arkivet.
function archiveEvents() {
  if (SHOT) return;
  const ids = games.map((g) => g.id);
  const now = Date.now();
  for (const g of games) {
    if (!(g.features || []).includes('events')) continue;
    const feed = g.id === 'genshin' && eventFeed ? eventFeed.data.genshin : [];
    const next = EventLog.archiveEnded(store.data.eventLog, ids, g.id, feed, store.data.events?.[g.id], now);
    if (next) { store.data.eventLog = next; store.save(); }
  }
}

function dropContext(demoOn, plan) {
  const now = Date.now();
  return { games, demoOn, plan, now, sample: demoOn ? demo.doubleDrops(now) : null };
}

// Det vinduet får se. Demo-økter legges på i minnet og lagres aldri.
// Innebygde spill pluss brukerens egne (electron/customgames.cjs). Kalles etter at filen er lest og etter hver endring.
function rebuildGames() {
  const chosen = settings.read(store.data).gameServers; // reset times follow the chosen server (spec 194)
  games = [...builtIn.map((g) => Servers.withServer(g, chosen)), ...CustomGames.cleanCustomGames(store.data.customGames, builtIn).map(CustomGames.toGame)];
}

// Økter før reglene (spec 206): lagrede økter, eller demoøkter i minnet. Delt av state() og forhåndsvisningen av sporingsreglene.
function rawSessions(s) {
  if (s.demo && !demoSessions) demoSessions = demo();
  const builds = Builds.builds(s, scanner, store.data.owned);
  const stored = CustomGames.cleanCustomGames(store.data.customGames, builtIn);
  const customGames = demo.customGamesView(stored, s.demo, store.data);
  const showDemoGame = customGames.some((g) => g.demo);
  const shown = showDemoGame ? [...games, ...customGames.map(CustomGames.toGame)] : games; // demospillet bare i minnet
  const act = demo.activity(store.data, s.demo, demoSessions, builds);
  const sessions = demo.viewSessions(store.data, s.demo, demoSessions, builds, showDemoGame, new Set(shown.map((g) => g.id)));
  return { builds, customGames, showDemoGame, shown, act, sessions };
}

// Stille strekk som hører til øktene vinduet ser: demostrekk for demoøkter, lagrede for ekte. Aldri blandet.
function idleFor(sessions) {
  if (sessions.some((x) => x.demo)) return demoIdle = demoIdle || demo.idle(demoSessions || []);
  return TrackRules.cleanIdle(store.data.idle, store.data.sessions);
}
const rulesOf = (s) => ({ mergeGap: s.mergeGap, minSession: s.minSession, idleTimeout: s.idleTimeout });

function state() {
  const s = settings.read(store.data);
  const useDemo = s.demo;
  const { builds, customGames, showDemoGame, shown, act, sessions } = rawSessions(s);
  const { owned, sampleOwned = [] } = act;
  const { plan, wishlist } = demo.withDemoLists(store.data, useDemo); // bare i minnet, se stripDemo* under
  const savingsSrc = demo.savingsSources(store.data, useDemo, Date.now(), builds); // delt med testene (demo.savingsSources)
  const dd = demo.withDemoData(store.data, useDemo, Date.now(), builds); // demo-lag, -historikk, -artefakt og -kjøp, bare i minnet
  if (!dd.passes) samplePasses = null;
  const passes = Passes.read(samplePasses ?? dd.passes ?? store.data.passes, games, Date.now());
  const storyDemo = !storyEdited && !!dd.story;
  const realGear = store.data.gear?.genshin;
  const gearSample = !!dd.gear && !realGear?.pieces?.length && !realGear?.runs?.length;
  const away = Away.cleanAway(store.data.away, store.data.sessions);
  return {
    games: shown,
    customGames, // [{ id, name, process, template, accent, added, source, demo? }]
    // Økter med kort pause mellom vises som én (bare visning; lagrede økter endres ikke her).
    // Korrigert spilletid (away.cjs) kuttes ut først, så dag, uke, rekorder og Wrapped følger med.
    sessions: TrackRules.applyRules(sessions, { away, idle: idleFor(sessions), journal: store.data.journal, rules: rulesOf(s) }), // spec 206: korrigert spilletid og stille tid ut, så sammenslåing, så minstelengde
    away, // korrigert spilletid: { 'spill:start': [{ from, to }] }, bare ekte økter
    owned, sampleOwned,
    ranks: Ranks.read(dd.ranks ?? store.data.ranks, games),
    ranksDemo: sampleOwned,
    modeRunsDemo: dd.modeRunsDemo ?? [],
    modeRuns: ModeRuns.read(dd.modeRuns ?? store.data.modeRuns, games, Date.now()),
    ...seasons.read(store.data, useDemo),
    ...drops.read(store.data, dropContext(useDemo, plan)),
    gallery: store.data.gallery,
    notes: store.data.notes || {},
    plan, // oppgraderingsplan per spill (demo-plan i minnet i demo-modus)
    obtained: store.data.obtained || {}, // { spill: { figur: { date: 'YYYY-MM', how } } }, satt av brukeren
    pulls: savingsSrc.pulls, // { spill: { wallet, pity, guaranteed, log } }, ført av brukeren
    goals: dd.goals || store.data.goals || {}, // mål per spill (electron/goals.cjs), målt mot spilletid og samling
    resolutions: dd.resolutions || store.data.resolutions || {},
    savings: dd.savings || store.data.savings || {}, // Savings-fanen: { spill: { welkin, extra, reserve } }
    spending: dd.spending || store.data.spending || {}, // Spending-fanen: { spill: { budget?, log } }, ført av brukeren (electron/spending.cjs)
    wishDemo: demo.wishDemo(store.data, useDemo), // spill der wishlist er demo-lista; vinduet sender det tilbake ved lagring (src/wishlistSync.js)
    wishlistDemo: savingsSrc.wishlistDemo, // spill der ønskelista over er demo-lista
    pullsDemo: savingsSrc.pullsDemo, // spill der lommeboken over er demo-lommeboken
    walletLogDemo: savingsSrc.walletLogDemo, // spill der lommebokloggen under er demo-loggen
    wishlist, // figurer man vil ha, per spill (demo-ønskeliste i minnet i demo-modus)
    journal: store.data.journal || {}, // øktjournal: { 'spill:start': { tags, note } }, bare ekte økter
    versionNotes: store.data.versionNotes || {}, // Version diary: { spill: { versjon: notat } } (electron/versionNotes.cjs)
    events: dd.events || store.data.events || {}, // demo-events bare i minnet (set-events fjerner dem); manuelle events, belønninger og avhaking per spill (electron/events.cjs)
    eventLog: store.data.eventLog || {}, // arkiv over ferdige events per spill (electron/eventlog.cjs), brukes av Version recap
    eventFeed: eventFeed ? { genshin: eventFeed.data.genshin } : {}, // hentet eventliste (community-data)
    sampleTeams: demo.sampleTeamGames(dd),
    teams: dd.teams || store.data.teams || {}, // lag fra Teams-fanen, per spill
    loadouts: dd.loadouts || Loadouts.cleanLoadouts(store.data.loadouts), // lagret utstyr per lagdel (electron/loadouts.cjs); demo-utstyret bare i minnet
    homeJournal: dd.homeJournal || store.data.homeJournal || {}, // Home journal: prosjekter per spill (electron/homejournal.cjs), demo-prosjekter bare i minnet
    progress: { genshin: GameProgress.cleanProgress(dd.progress ? progressPreview || dd.progress.genshin : store.data.progress.genshin),
      ...Object.fromEntries(areaGames.map(id => [id, GameProgress.cleanProgress(dd.areas?.[id] ? areasPreview[id] || dd.areas[id] : store.data.progress[id], kindIdsOf(id))])) },
    progressDemo: !!dd.progress,
    areasDemo: Object.keys(dd.areas || {}), // spill der distriktene er demo-data (bare i minnet, #71)
    sessionPlan: dd.sessionPlan || store.data.sessionPlan || {}, // demo-mal bare i minnet (Busy day); Sessions › Plan: mal og planer per spill (electron/sessionplan.cjs)
    weeklyCaps: WeeklyCaps.read(dd.weeklyCaps ?? store.data.weeklyCaps, games), // ukentlige tak (spec 141); demo-lesinger bare i minnet, ingen skriving fra vinduet
    checklist: Checklist.read(store.data.checklist), // daglig/ukentlig sjekkliste: { checks, days }
    updateDay: UpdateDay.read(store.data.updateDay), // Update day: avkrysninger per spill og versjon (electron/updateday.cjs)
    livestream: dd.livestream || Livestream.read(store.data.livestream), // Livestream day: koder og reveals per spill og versjon (electron/livestream.cjs); demo-rader bare i minnet
    seasonBoard: dd.seasonBoard || store.data.seasonBoard || {}, // Season board: sesonger og to-dos per spill (electron/seasonboard.cjs); demo-rader bare i minnet
    livestreamDemo: Object.keys(dd.livestream || {}), // spill der livestream over er demo-data
    stamina: dd.stamina || store.data.stamina || {}, // sist leste stamina per spill: { spill: { value, at } }
    resinLog: ResinLog.readLog(store.data.resinLog, games, Date.now()), // alle leste resin-verdier per spill (electron/resinlog.cjs), for Wasted resin
    profile: Profile.readProfile(store.data.profile), // lokal profil (electron/profile.cjs), klar for synk med konto
    story: { genshin: Story.cleanStory((storyDemo ? dd.story : store.data.story).genshin, storyQuests) },
    storyDemo,
    weeklyBosses: WeeklyBosses.read(store.data.weeklyBosses, games, Date.now()), // ukentlige bosser tatt denne uka (electron/weeklybosses.cjs)
    endgameLog: EndgameLog.cleanLog(dd.endgameLog || store.data.endgameLog), // resultater lest fra endgame-skjermen, per spill (electron/endgame-log.cjs); demo-rader bare i minnet
    endgameLogDemo: Object.keys(dd.endgameLog || {}).filter(id => !EndgameLog.hasRuns(store.data.endgameLog, id) && EndgameLog.hasRuns(dd.endgameLog, id)), // spill der loggen over er demo-data
    endgameTargetsDemo: dd.endgameLog && !Array.isArray(store.data.endgameLog?.genshin?.targets) ? ['genshin'] : [],
    dexDemo: !!dd.dex, // Collections viser eksempeltall (skrivebeskyttet i siden)
    dex: Dex.cleanAll(dd.dex || store.data.dex, games), // samlingsbok-tall per spill (electron/dex.cjs); demo-rader bare i minnet
    bag: Bag.cleanBag(dd.bag || store.data.bag), // bag-tall lest fra inventaret, per spill (electron/bag.cjs)
    dailyRead: dd.dailyRead || Daily.cleanDaily(store.data.dailyRead), // daglige kommisjoner og Battle Pass lest fra skjermen (electron/daily-read.cjs); demo bare i minnet
    charNotesDemo: dd.charNotes ? 'genshin' : null,
    charNotes: CharNotes.cleanCharNotes(dd.charNotes || store.data.charNotes, knownCharacters),
    gear: Gear.cleanGear(dd.gear || store.data.gear), // siste skannede artefakt, lest inventar og domenerunder per spill (electron/gear.cjs)
    gearDemo: { pieces: gearSample, runs: gearSample, last: !!dd.gear?.genshin?.last && !realGear?.last }, // demo-rader i gear er bare i minnet
    breaks: Breaks.cleanBreaks(dd.breaks || store.data.breaks, breakIds()),
    playedToday: Breaks.playedToday(store.data.sessions, Object.keys(store.data.active).length, Date.now()), // også for skjulte spill; samme regel som set-breaks
    played: Played.cleanPlayed(dd.played || store.data.played, games), // Records › Played log (electron/played.cjs); demo-rader bare i minnet
    patchChangesDemo: useDemo ? demo.PATCH_CHANGES : [], // Patch changes: prøverader, bare i minnet i demo-modus (docs/specs/98.md)
    shelf: Shelf.cleanShelf(dd.shelf || store.data.shelf, games), // Game shelf: status per spill (electron/shelf.cjs), demo-status bare i minnet
    welcome: Welcome.cleanWelcome(store.data.welcome, games), // Welcome back: når hvert spill sist ble markert som tatt igjen (electron/welcome.cjs)
    realm: useDemo ? {} : Realm.cleanRealm(store.data.realm, Date.now()), // siste leste coins og butikkvarer i teapot (electron/realm.cjs), aldri demo-data
    cooldowns: Cooldowns.read(dd.cooldowns || store.data.cooldowns, games, Date.now()), // siste bekreftede ventetider (electron/cooldowns.cjs); demo-verdier bare i minnet
    passes,
    passesDemo: dd.passes ? Object.keys(passes) : [],
    checkin: Checkin.read(dd.checkin || store.data.checkin, games, Date.now()), // dager markert som incheckede per spill (electron/checkin.cjs); demo-verdier bare i minnet
    checkinDemo: Object.keys(dd.checkin || {}), // spill der checkin over er demo-data
    cooldownsDemo: dd.cooldownsDemo || [], // spill der cooldowns over er demo-data
    staminaDemo: dd.staminaDemo || [], // spill der stamina over er demo-data (skjemaet starter tomt, spec 140)
    pins: Pins.readPins(store.data.pins), // pins, nylig besøkt og favorittspill (electron/pins.cjs)
    visit: Visit.readVisit(store.data.visit), // sist åpnet, for Today › Since last time (electron/visit.cjs)
    inbox: Inbox.read(store.data.inbox), // siste ~20 sendte/holdte varsler + lest (electron/inbox.cjs)
    targets: store.data.targets || {}, // byggemål: { spill: { figur: { stat: { min, max } } } }
    round: Round.forToday(round, Date.now()), // Home › Daily round, aldri lagret
    playing: Object.keys(store.data.active), // spill som måles nå (ingen tid, bare hvilke)
    settings: { ...s, startWithWindows: app.getLoginItemSettings().openAtLogin },
    app: { platform: process.platform, version: app.getVersion(), data: store.file, packaged: app.isPackaged, recovered: store.recovered },
    health: SHOT ? demo.health(Date.now()) : { bannersAt: banners?.checkedAt ?? null, newErrors: ErrorLog.newSince(errors?.list, settings.read(store.data).errorsSeenAt) }, // footerens statuslinje, aldri lagret (idé 169)
    backups, // automatiske og manuelle backuper, nyeste først (electron/backup.cjs)
    update: updater ? updater.state : { status: 'off' },
    account: store.data.account || null, // klargjort for innlogging senere
    realSessions: store.data.sessions.length,
    banners: SHOT ? { genshin: demo.banners(Date.now()) } : banners ? { genshin: banners.data.genshin, genshinLast: banners.data.last || {}, genshinRuns: banners.data.runs || {} } : {},
    walletLog: (() => { const w = savingsSrc.walletLog; return Object.fromEntries(Object.keys(w).map((id) => [id, WalletLog.readLog(w, id, Date.now())])); })(), // lommebokloggen per spill (idé 124)
    valuehist: ValueHist.read(dd.valuehist || store.data.valuehist), // verdihistorikk per karakter (electron/valuehist.cjs)
    manuals: manualRecords(), // verdiene du la inn for hånd, med siste skanning, for konflikter (idé 77)
    review: Review.read(store.data.review), // verdier skanneren var usikker på og valgene dine (electron/review.cjs)
    scanlog: ScanLog.read(store.data.scanlog), // skannerloggen (electron/scanlog.cjs), bare ekte lesinger
    // Scanner › Health and Settings: one entry per game that has an active reader
    scanner: Object.fromEntries(Scan.LIST.filter((id) => Scan.active(Scan.layoutFor(id)).length && games.some((g) => g.id === id)).map((id) => [id, { running: !!tracker?.running.has(id), size: scanners[id]?.size || null, sizeAt: scanners[id]?.sizeAt || null, yields: scannerYields(), cost: scanners[id]?.cost || null }])),
    scanned: Scanned.read(store.data.scanned, scanGames()), // what the scanner read from character screens of games without scans.json (electron/scanned.cjs)
    builds: { genshin: builds },
    history: { genshin: history ? history.data.chars : {} }, // daterte build-bilder (electron/history.cjs)
  };
}

const scannerYields = () => preview.yieldsScanner(app.getVersion(), tracker?.names);

// Bilde av hver skjerm i full oppløsning, som BGRA-piksler. Brukes bare av skanneren, bare
// mens Genshin kjører, og bildene lagres aldri.
async function captureScreens(isCurrent) {
  const displays = screen.getAllDisplays();
  const width = Math.max(...displays.map((d) => Math.round(d.size.width * d.scaleFactor)));
  const height = Math.max(...displays.map((d) => Math.round(d.size.height * d.scaleFactor)));
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width, height } });
  if (!isCurrent()) return [];
  return sources.map((s) => s.thumbnail).filter((t) => !t.isEmpty()).map((t) => ({ ...t.getSize(), bgra: t.toBitmap() }));
}

// Endgame result reader (idea 100): off until real result screenshots confirm the screen region and wording.
const ENDGAME_READER = false;
// The daily screen reader (idea 101) is built but off until daily.reader is no longer false.
const dailyConfig = () => { const d = games.find((x) => x.id === 'genshin')?.daily; return d && d.reader !== false ? d : null; };
// A full commissions read from today's game day ticks the checklist item; a lower read never unticks. True when the checklist changed.
function tickDaily(read, now) {
  const check = games.find((x) => x.id === 'genshin')?.daily?.commissions?.check;
  const next = Daily.tick(store.data.checklist, games, 'genshin', check, read, now);
  if (next === store.data.checklist) return false;
  store.data.checklist = next;
  return true;
}
// Collections (idea 70): bare vinduet til spillet, aldri hele skjermen. Gir ett bilde som BGRA, eller null uten vindu med nøyaktig dette navnet.
async function captureWindow(title, isCurrent) {
  const sources = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 3840, height: 2160 } });
  if (!isCurrent()) return null;
  const src = sources.find((s) => s.name === title && !s.thumbnail.isEmpty());
  return src ? { ...src.thumbnail.getSize(), bgra: src.thumbnail.toBitmap() } : null;
}

const materialIds = new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(__dirname, '../src/data/genshin-details.json'), 'utf8')).materials || {}));

// Artefakt-inventaret og domenebelønninger (idé 96 og 123) er bygd og testet mot tekst- og pikselfiksturer, men regionene og fargene
// er ikke målt mot ekte skjermbilder ennå (docs/specs/96.md, åpent spørsmål 2). Slå på først når de er målt.
const READ_INVENTORY = false;
const READ_DOMAIN_REWARDS = false;

// The games' files with their character lists, for the scanner stores (electron/scanned.cjs, gear.cjs, ranks.cjs).
function scanGames() {
  return games.map((g) => ({ ...g, characters: knownCharacters[g.id] }));
}

// A scanner for every layout whose game is installed. They share one capture and one OCR worker. Genshin's keeps its scans in
// scans.json (sink 'record'); the others hand what they read to handlers.result (sink 'emit') and write no file.
function startScanners() {
  const ocr = Scanner.tesseract();
  const shared = { capture: captureScreens, encode: (bgra, width, height) => nativeImage.createFromBitmap(bgra, { width, height }).toPNG(), ocr };
  for (const id of Scan.LIST) {
    const game = games.find((g) => g.id === id);
    if (!game) continue;
    const layout = Scan.validate(Scan.layoutFor(id), path.join(__dirname, '../test/fixtures')); // a confirmed reader needs its screenshot fixture, also in the packaged app
    scanners[id] = layout.sink === 'record' ? startGenshin(layout, game, shared) : startEmit(layout, game, shared);
    if (layout.sink === 'record') scanner = scanners[id];
  }
  recordHistory();
  for (const s of Object.values(scanners)) s.start();
}

// Everything a game other than the first layout's reads: no scans.json, a result handler that routes by patch key.
function startEmit(layout, game, shared) {
  const file = path.join(__dirname, `../src/data/${game.id}-characters.json`);
  const raw = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  return new Scanner(null, {
    ...shared, layout, game,
    data: { characters: (Array.isArray(raw.characters) ? raw.characters : []).filter((c) => c && c.id && c.name).map((c) => ({ id: c.id, name: c.name })) },
    enabled: () => settings.read(store.data).scanner && !!tracker?.running.has(game.id) && !scannerYields(),
    handlers: {
      // Routes a read by its patch key. Gives saved, unchanged, unsure or null (nothing to store), which the scanner logs.
      result: (gameId, { char, patch, conf }, now) => {
        const gs = scanGames();
        let key = null;
        let r = null;
        if (patch.piece) [key, r] = ['gear', Gear.recordWorn(store.data.gear, gs, gameId, { char, slot: patch.piece.slot, piece: patch.piece }, conf, now)];
        else if (patch.rank != null) [key, r] = ['ranks', Ranks.recordScan(store.data.ranks, gs, gameId, char, patch.rank, conf, now)];
        else if (patch.attributes || patch.weapon) [key, r] = ['scanned', Scanned.applyRead(store.data.scanned, gs, gameId, char, patch, conf, now)];
        if (!r) return null;
        if (r.all !== store.data[key]) { store.data[key] = r.all; store.save(); push(); }
        return r.status;
      },
    },
    onRead: (entry) => {
      const log = ScanLog.record(store.data.scanlog, entry, Date.now());
      if (log === store.data.scanlog) return;
      store.data.scanlog = log;
      store.save();
      push();
    },
  });
}

function startGenshin(layout, game, shared) {
  const characters = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/data/genshin-characters.json'), 'utf8'));
  const details = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/data/genshin-details.json'), 'utf8'));
  return new Scanner(app.getPath('userData'), {
    ...shared, layout, game,
    data: Genshin.namesFrom(characters, details),
    // Uavhengig av tidsmålingen: skanner også når målingen er på pause eller slått av for Genshin.
    // Preview lar skanneren hvile mens den offisielle Atlas også kjører, så ikke to apper leser skjermen samtidig.
    enabled: () => settings.read(store.data).scanner && !!tracker?.running.has('genshin') && !scannerYields(),
    handlers: {
      relic: (result) => {
        const next = Gear.recordScan(store.data.gear, games.map((g) => g.id), 'genshin', result, Date.now());
        if (next) { store.data.gear = next; store.save(); }
      },
      // Artefakt-inventaret og domenebelønninger (idé 96 og 123): av til regionene er målt (se READ_* over).
      inventory: READ_INVENTORY ? (result) => {
        const next = Gear.recordScan(store.data.gear, games.map((g) => g.id), 'genshin', result, Date.now());
        if (next) { store.data.gear = next; store.save(); }
      } : undefined,
      run: READ_DOMAIN_REWARDS ? (run, now) => {
        const next = Gear.recordRun(store.data.gear, games.map((g) => g.id), 'genshin', run, now);
        if (next) { store.data.gear = next; store.save(); }
      } : undefined,
      realm: ({ coins, rank, shop }, now) => {
        const g = games.find((x) => x.id === 'genshin');
        if (!g?.realm) return;
        let all = store.data.realm;
        if (coins) all = Realm.applyCoins(all, g.id, { ...coins, rank }, now) || all;
        if (shop) all = Realm.applyShop(all, g.id, shop, Checklist.gameWeek(now, g.checklist?.reset), now) || all;
        if (all === store.data.realm) return;
        store.data.realm = all;
        store.save();
        push();
      },
      // Bag counts (idea 99): bare når spillet har featuren bag. Gir hva som skjedde, så skannerloggen får en rad.
      bag: (games.find((x) => x.id === 'genshin')?.features || []).includes('bag') ? ({ id, count, conf }, now) => {
        if (!materialIds.has(id)) return null;
        const r = Bag.applyRead(store.data.bag, games.map((g) => g.id), 'genshin', { id, count, conf }, now);
        if (!r) return null;
        if (r.all !== store.data.bag) { store.data.bag = r.all; store.save(); push(); }
        return r.status;
      } : undefined,
      // Endgame result reader (idea 100). Av til Mathias har gitt skjermbilder som viser at REGIONS.endgame og ordlyden i endgameRead stemmer
      // (docs/specs/100.md, Open questions): sett ENDGAME_READER til true da. Uten handleren endgame leses ikke skjermen.
      endgame: ENDGAME_READER ? (reading, now) => {
        const g = games.find((x) => x.id === 'genshin');
        const conf = g?.endgameRead?.[reading.mode];
        if (!conf) return null;
        // The teams saved in Atlas right now for this mode's slots. Never demo teams: store.data, not state().
        const saved = Teams.sanitizeForGame(games, g.id, store.data.teams?.[g.id]) || {};
        const teams = Object.fromEntries((conf.slots || []).filter((k) => saved[k]).map((k) => [k, saved[k]]));
        const r = EndgameLog.record(store.data.endgameLog, games.map((x) => x.id), g.id, { ...reading, teams }, now);
        if (!r) return null;
        if (r.all !== store.data.endgameLog) { store.data.endgameLog = r.all; store.save(); push(); }
        return r.status;
      } : undefined,
      // Daily commissions and Battle Pass (idea 101): the reader stays off while the game file has daily.reader false (no real screenshots yet).
      daily: dailyConfig() ? (kind, reading, now) => {
        const r = Daily.applyRead(store.data.dailyRead, games.map((g) => g.id), 'genshin', kind, reading, now, games.find((x) => x.id === 'genshin')?.checklist?.reset);
        if (!r) return null;
        let changed = r.all !== store.data.dailyRead;
        if (changed) store.data.dailyRead = r.all;
        if (kind === 'commissions' && r.status !== 'unsure' && Daily.tickable(reading)) changed = tickDaily(r.all.genshin?.commissions, now) || changed;
        if (changed) { store.save(); push(); }
        return r.status;
      } : undefined,
      // Resin lest fra skjermen (to sjekker på rad): logges, og Home og Today får den ferskere verdien.
      resin: (value, now) => {
        const log = ResinLog.appendReading(store.data.resinLog, games, 'genshin', { at: now, value, src: 'scan' }, now);
        if (!log) return;
        store.data.resinLog = log;
        const fresh = Stamina.applyStamina(store.data.stamina, games, 'genshin', { value, at: now }, now);
        if (fresh) store.data.stamina = fresh;
        store.save();
        push();
      },
    },
    onValues: (id, changes, src, at) => {
      const next = ValueHist.record(store.data.valuehist, id, changes, src, at, settings.read(store.data).demo && !store.data.owned?.genshin?.length);
      if (next === store.data.valuehist) return;
      store.data.valuehist = next;
      store.save();
    },
    review: () => store.data.review,
    onReview: ({ held, at }) => {
      const next = Review.hold(store.data.review, held, at);
      if (next === store.data.review) return;
      store.data.review = next;
      store.save();
      push();
    },
    onRead: (entry) => {
      const log = ScanLog.record(store.data.scanlog, entry, Date.now());
      if (log === store.data.scanlog) return;
      store.data.scanlog = log;
      store.save();
      push();
    },
    onChange: () => { recordHistory(); push(); },
  });
}

// Sagt rett ut på hvert vindu (Electron har dem som standard): en senere endring kan da ikke slå dem av uten at testen ser det (#476).
const SECURE_PREFS = { contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, webviewTag: false };

// Vinduene viser bare appens egen side. Nye vinduer nektes (http(s)-lenker åpnes i nettleseren; andre protokoller
// kunne startet programmer på PC-en, electron/links.cjs), og siden kan ikke navigere bort fra appen (#476).
function lockNavigation(contents) {
  contents.setWindowOpenHandler(({ url }) => { if (isSafeExternal(url)) shell.openExternal(url); return { action: 'deny' }; });
  // Samme side (Reload-knappen, ruter etter #) er lov; alt annet stoppes.
  const page = (u) => String(u).split('#')[0];
  contents.on('will-navigate', (e, url) => { if (page(url) !== page(contents.getURL())) e.preventDefault(); });
}

function createWindow(hash) {
  const to = typeof hash === 'string' ? TrayPanel.openHash(hash) : null;
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    if (to) win.webContents.executeJavaScript(`location.hash=${JSON.stringify(to)}`).catch(() => {});
    return;
  }
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 860,
    minHeight: 560,
    show: false,
    backgroundColor: '#0E1013',
    icon: path.join(DIST, `icon${ICON}.png`),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0E1013', symbolColor: '#9B9C9E', height: 40 },
    ...(SHOT ? { x: -5000, y: 0 } : {}),
    webPreferences: { ...SECURE_PREFS, preload: path.join(__dirname, 'preload.cjs'), spellcheck: false, backgroundThrottling: !SHOT },
  });
  win.setMenu(null);
  win.webContents.on('render-process-gone', (_e, d) => logError('crash', `Window closed unexpectedly: ${d.reason} (exit code ${d.exitCode})`, 'window'));
  win.loadFile(path.join(DIST, 'index.html'), to ? { hash: to.slice(1) } : undefined);
  win.once('ready-to-show', () => (SHOT ? win.showInactive() : win.show()));
  lockNavigation(win.webContents);
  // Lukking ødelegger vinduet (frigjør minne); målingen fortsetter fra systemstatusfeltet,
  // med mindre "Keep running in the tray" er slått av.
  win.on('closed', () => {
    win = null;
    if (!SHOT && !settings.read(store.data).keepRunning) app.quit();
  });
}

// Nytt build-bilde for hver karakter som er endret (aldri demo). Feil stopper ikke skanneren.
function recordHistory() {
  try {
    history?.record(Genshin.mergeBuilds({}, scanner?.chars));
  } catch (e) {
    console.error('history', e);
  }
}

function push() {
  if (win) win.webContents.send('state', state());
  if (panel && !panel.isDestroyed()) panel.webContents.send('state', state());
}

// Lite panel ved siden av systemstatusfeltet. Skjules når det mister fokus.
function togglePanel() {
  if (panel && !panel.isDestroyed() && panel.isVisible()) return panel.hide();
  const b = tray?.getBounds();
  // Uten ikonposisjon (f.eks. Linux) brukes musepekeren.
  const at = b && b.width > 0 && b.height > 0 ? b : { ...screen.getCursorScreenPoint(), width: 0, height: 0 };
  const work = screen.getDisplayNearestPoint({ x: at.x, y: at.y }).workArea;
  const size = { width: 360, height: Math.min(580, work.height) }; // spec 164: høyden holdes innenfor skjermen panelet åpnes på
  const pos = TrayPanel.panelPosition(at, work, size) || { x: work.x + Math.round((work.width - size.width) / 2), y: work.y + Math.round((work.height - size.height) / 2) };
  if (!panel || panel.isDestroyed()) {
    panel = new BrowserWindow({
      ...size, ...pos, show: false, frame: false, resizable: false, movable: false, maximizable: false, minimizable: false,
      skipTaskbar: true, alwaysOnTop: true, fullscreenable: false, backgroundColor: '#16191D',
      webPreferences: { ...SECURE_PREFS, preload: path.join(__dirname, 'preload.cjs'), spellcheck: false },
    });
    panel.setMenu(null);
    lockNavigation(panel.webContents);
    panel.loadFile(path.join(DIST, 'index.html'), { hash: '/tray' });
    panel.on('blur', () => panel?.hide());
    panel.on('closed', () => { panel = null; });
    panel.once('ready-to-show', () => { panel.show(); panel.focus(); });
    return;
  }
  panel.setBounds({ ...pos, ...size });
  panel.webContents.send('state', state());
  panel.show();
  panel.focus();
}

// Varsler: hendelsene avledes på nytt hver gang, schedule() (electron/notify.cjs) avgjør Bell, Windows, hold og dropp.
// Det konflikter trenger fra hver karakter med manuell verdi: skannede verdier, siste skanntid og den manuelle posten.
function manualRecords() {
  const out = {};
  for (const [id, r] of Object.entries(scanner?.chars || {})) {
    if (r && r.manual) out[id] = { level: r.level ?? null, cons: r.cons ?? null, talents: r.talents ?? null, updated: r.updated || 0, lastRead: r.lastRead, manual: r.manual };
  }
  return out;
}

// Karakternavn per atlas-id for varslene fra skanneren.
const scanNames = () => Object.fromEntries((scanner?.data?.characters || []).map((c) => [c.id, c.name]));

let lastLocalDay = Breaks.localDay(Date.now());
function notifyTick() {
  if (!store) return;
  const day = Breaks.localDay(Date.now());
  if (day !== lastLocalDay) {
    lastLocalDay = day;
    push();
  }
  const now = Date.now();
  const s = settings.read(store.data);
  const wishes = games.flatMap((g) => Notify.wishEvents(g.id, store.data.wishlist?.[g.id], banners?.data?.[g.id], now));
  const endings = games.flatMap((g) => Notify.eventEndEvents(g.id, Notify.eventList(g.id === 'genshin' && eventFeed ? eventFeed.data.genshin : [], store.data.events?.[g.id]), now));
  const events = [...pending.values(), ...Notify.sessionEvents(store.data.sessions, games, STARTED), ...Notify.resetEvents(games, store.data.checklist?.checks, now), ...wishes, ...Notify.versionEvents(games, now), ...Notify.livestreamEvents(games, now), ...endings, ...Notify.staminaEvents(games, store.data.stamina, now), ...Notify.cooldownEvents(games, store.data.cooldowns, now), ...Notify.checkinEvents(games, store.data.checkin, now), ...Notify.scanEvents(store.data.scanlog, scanNames(), now), ...Notify.checkEvents(store.data.review, scanNames(), now), ...Notify.conflictEvents(manualRecords(), scanNames(), now)];
  const { hold, toasts, bell, done } = Notify.schedule(events, { settings: s, breaks: Breaks.cleanBreaks(store.data.breaks, breakIds()), playing: [...(tracker?.running || [])], notified: store.data.notified }, now);
  pending = new Map(hold.map((e) => [e.key, e]));
  const before = store.data.inbox;
  store.data.inbox = Inbox.record(Inbox.record(before, bell.held, 'held', now), bell.sent, 'sent', now);
  if (store.data.inbox !== before) { store.save(); push(); }
  if (!done.length) return;
  store.data.notified = Notify.markSent(store.data.notified, done, now);
  store.save();
  if (!Notification.isSupported()) return;
  for (const e of toasts) show(e);
}

function show(e) {
  const n = new Notification({ title: e.title, body: e.body, silent: true });
  n.on('click', createWindow);
  n.show();
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(path.join(DIST, `tray${ICON}.png`)));
  tray.setToolTip(app.getName());
  const menu = () => Menu.buildFromTemplate([
    { label: 'Open Atlas', click: () => createWindow() },
    {
      label: 'Pause tracking',
      type: 'checkbox',
      checked: settings.read(store.data).paused,
      click: (item) => change('paused', item.checked),
    },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);
  tray.on('click', togglePanel);
  tray.on('double-click', () => { panel?.hide(); createWindow(); });
  tray.on('right-click', () => tray.popUpContextMenu(menu()));
}

function applyLogin(enabled, startMinimised) {
  const item = Startup.loginItem(enabled, startMinimised);
  if (!item) return false;
  app.setLoginItemSettings(item);
  return true;
}

function change(key, value) {
  if (key === Startup.LOGIN_KEY) {
    if (!settings.valid(key, value) || !applyLogin(value, settings.read(store.data).startMinimised)) return;
  } else {
    // Demospillet finnes bare i minnet: innstillinger for det lagres aldri, ellers arves de av et ekte spill med samme id.
    if (key === 'disabledGames' && Array.isArray(value)) value = GameIds.cleanDisabledGames(value, demo.CUSTOM_GAMES.map((g) => g.id), CustomGames.cleanCustomGames(store.data.customGames, builtIn));
    if (!settings.write(store.data, key, value)) return;
    if (key === 'scanner' && !value) {
      for (const s of Object.values(scanners)) s.cancelPending();
      // A restart before the next autosave must not reinstate the previous opt-in.
      try {
        store.flush();
      } catch {
        store.save(); // flush cleared any pending write, including unrelated changes.
        push();
        dialog.showErrorBox('Could not save screen reading settings',
          'Screen reading is off now. Atlas will retry saving. If you restart before it saves, screen reading may turn back on.');
        return false;
      }
      push();
      return true;
    }
    // Start minimised endrer argumentene til en allerede slått på oppstart.
    if (key === 'gameServers') rebuildGames();
    if (key === 'startMinimised') applyLogin(app.getLoginItemSettings().openAtLogin, value);
  }
  store.save();
  if (key === 'paused' || key === 'disabledGames') tracker?.tick();
  push();
}

ipcMain.handle('state', () => state());
ipcMain.handle('set-inbox-read', (_e, value) => {
  const next = Inbox.applyRead(store.data.inbox, value);
  if (!next) return;
  store.data.inbox = next;
  store.save();
});
ipcMain.handle('set-mode-runs', (_e, gameId, action) => {
  if (!games.some(g => g.id === gameId && g.features.includes('mode-runs'))) return false;
  const next = ModeRuns.applyAction(store.data.modeRuns, games, gameId, action, Date.now());
  if (!next) return false;
  store.data.modeRuns = next;
  store.save();
  push();
  return true;
});
ipcMain.handle('set-rank', (_e, gameId, charId, rank) => {
  if (!knownCharacters[gameId]?.has?.(charId)) return false;
  const next = Ranks.applyRank(store.data.ranks, games, gameId, charId, rank, store.data.owned?.[gameId], Date.now());
  if (!next) return false;
  store.data.ranks = next;
  store.save();
  push();
  return true;
});
ipcMain.handle('set-owned', (_e, gameId, id, selected) => {
  if (!games.some((g) => g.id === gameId)) return;
  const next = demo.changeOwned(store.data.owned[gameId], id, selected);
  if (!next) return;
  store.data.owned[gameId] = next;
  store.save();
  push();
});
// Ønskeliste: figurer man vil ha. Lagres som id-er per spill, uten duplikater.
ipcMain.handle('set-wishlist', (_e, gameId, ids, shownDemo, delta) => {
  if (!demo.saveWishlist(store.data, games.map((g) => g.id), gameId, ids, settings.read(store.data).demo, typeof shownDemo === 'boolean' ? shownDemo : undefined, delta)) return;
  store.save();
  push(); // vinduet får lista slik en omstart ville vist den (uten demo-figurer som ikke er valgt); wishlistDemo følger med, så Home viser samme mål
});
ipcMain.handle('set-double-drops', (_e, gameId, eventId, used) => {
  const demoOn = settings.read(store.data).demo;
  const { plan } = demo.withDemoLists(store.data, demoOn);
  if (!drops.write(store, dropContext(demoOn, plan), gameId, eventId, used)) return false;
  push();
  return true;
});
// Oppgraderingsplan: kø av { id, char, kind, slot, from, to } per spill (rekkefølgen er prioriteten).
ipcMain.handle('set-plan', (_e, gameId, items) => {
  const next = applyPlan(store.data.plan, games.map((g) => g.id), gameId, demo.stripDemoPlan(items));
  if (!next) return;
  store.data.plan = next;
  store.save();
});
// Når og hvordan en figur ble eid, rettet av brukeren. date "YYYY-MM" og how er valgfrie; tomme felt fjernes.
ipcMain.handle('set-obtained', (_e, gameId, charId, values) => {
  const next = applyObtained(store.data.obtained, games.map((g) => g.id), gameId, charId, values);
  if (!next) return;
  store.data.obtained = next;
  store.save();
});
// Pulls: lommebok, pity og 5★-logg per spill. Valideringen ligger i electron/pulls.cjs (delt med src/pulls.js).
ipcMain.handle('set-pulls', (_e, gameId, value, typed) => {
  const saved = demo.savePulls(store.data, games, gameId, value, settings.read(store.data).demo, Date.now(), Array.isArray(typed) ? typed : undefined);
  if (!saved) return;
  store.data.pulls = saved.pulls;
  store.data.walletLog = saved.walletLog; // idé 124
  store.save();
  push(); // demo-datoen og demo-målet på Home skal forsvinne med en gang, som etter en omlasting
});
// Øktjournal: merkelapper og notat for én ekte økt. Validering i electron/journal.cjs (delt med src/journal.js); demo-økter avvises.
ipcMain.handle('set-journal', (_e, gameId, start, value) => {
  const next = applyJournal(store.data.journal, games, store.data.sessions, gameId, start, value);
  if (!next) return;
  store.data.journal = next;
  store.save();
});

// Korrigert spilletid: strekk der spillet sto på mens brukeren var borte, for én ekte økt. Validering i electron/away.cjs
// (delt med src/away.js); demo-økter og ugyldige strekk avvises. Lagrede økter endres ikke.
ipcMain.handle('set-away', (_e, gameId, start, ranges) => {
  const next = Away.applyAway(store.data.away, games, store.data.sessions, gameId, start, ranges);
  if (!next) return false;
  store.data.away = next;
  store.save();
  push();
  return true;
});

// Version diary: notat for én versjon. Validering i electron/versionNotes.cjs (delt med src/versionDiary.js).
ipcMain.handle('set-version-note', (_e, gameId, version, value) => {
  const next = applyVersionNote(store.data.versionNotes, games, gameId, version, value);
  if (!next) return;
  store.data.versionNotes = next;
  store.save();
});

// Savings-innstillinger (Welkin, ekstra inntekt). Valideringen ligger i electron/savings.cjs (delt med src/savings.js).
ipcMain.handle('set-savings', (_e, gameId, value) => {
  const next = applySavings(store.data.savings, games, gameId, demo.stripDemoSavings(value));
  if (!next) return;
  store.data.savings = next;
  store.save();
});
// Spending: kjøplogg og månedsbudsjett for ett spill. Valideringen ligger i electron/spending.cjs (delt med src/spending.js).
ipcMain.handle('set-spending', (_e, gameId, value) => {
  const next = applySpending(store.data.spending, games, gameId, demo.stripDemoSpending(value));
  if (!next) return;
  store.data.spending = next;
  store.save();
});
ipcMain.handle('set-resolutions', (_e, year, list) => {
  const next = applyResolutions(store.data.resolutions, games, year, demo.stripDemoResolutions(list));
  if (!next) return false;
  store.data.resolutions = next;
  store.save();
  return true;
});
// Mål (Plan › Goals): hele listen for ett spill. Rensingen ligger i electron/goals.cjs (delt med src/goals.js).
ipcMain.handle('set-goals', (_e, gameId, list) => {
  const next = applyGoals(store.data.goals, games, gameId, demo.stripDemoGoals(list));
  if (!next) return;
  store.data.goals = next;
  store.save();
});
ipcMain.handle('set-story', (_e, gameId, value) => {
  const next = Story.setQuest(store.data.story, storyGames, gameId, storyQuests, value, Date.now());
  if (!next) return false;
  storyEdited = true; // Keep samples hidden when the player unticks the last part.
  store.data.story = next;
  store.save();
  push();
  return true;
});

// Ukentlige bosser (Progress › Endgame): kryss av/fra én boss for denne uka. Valideringen ligger i electron/weeklybosses.cjs.
ipcMain.handle('weeklyBosses:toggle', (_e, gameId, bossId) => {
  const next = WeeklyBosses.applyToggle(store.data.weeklyBosses, games, gameId, bossId, Date.now());
  if (!next) return;
  store.data.weeklyBosses = next;
  store.save();
});
// Lag (Teams-fanen): plassnavn -> opptil 4 id-er eller null. Rensingen ligger i electron/teams.cjs (delt med src/teams.js).
ipcMain.handle('set-teams', (_e, gameId, teams) => {
  const submitted = demo.stripDemoTeams(teams, store.data.teams?.[gameId], gameId, settings.read(store.data).demo);
  const clean = Teams.sanitizeForGame(games, gameId, submitted);
  if (!clean) return;
  store.data.teams = { ...(store.data.teams || {}), [gameId]: clean };
  store.save();
  // Refresh the team source after main strips sample slots from the first save.
  if (demo.replacedSampleTeams(teams, submitted, clean)) push();
});
// Saved gear for the halves of a setup (Gear check, spec 134). Cleaning lives in electron/loadouts.cjs (shared with the window).
ipcMain.handle('set-loadout', (_e, gameId, slot, value) => {
  const next = Loadouts.applyLoadout(store.data.loadouts, games.map((g) => g.id), gameId, slot, value);
  if (!next) return;
  store.data.loadouts = next;
  store.save();
});
// Event rewards: manuelle events, belønninger og avhaking. Rensingen ligger i electron/events.cjs (delt med src/events.js).
registerEvents({ ipcMain, gameIds: games.map((g) => g.id), data: () => store.data, save: () => store.save(), strip: demo.stripDemoEvents, archive: archiveEvents, push });
// Home journal: hele prosjektlisten for ett spill (demo-prosjekter strippes først). Rensingen ligger i electron/homejournal.cjs.
ipcMain.handle('set-home-journal', (_e, gameId, list) => {
  const next = HomeJournal.applyHomeJournal(store.data.homeJournal, games, gameId, demo.stripDemoHomeJournal(list));
  if (!next) return;
  store.data.homeJournal = next;
  store.save();
});
// Velg et skjermbilde med systemdialogen. Bare stien og filens dato returneres, bildet lagres aldri. Dialogen åpner i sist brukte mappe.
ipcMain.handle('home-shot-pick', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Images', extensions: HomeJournal.SHOT_EXT }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const f = r.filePaths[0];
  // Sjekk stien før filen røres: en nettverkssti skal ikke engang få en stat (#474).
  if (!HomeJournal.validShotPath(f)) return null;
  try {
    const st = fs.statSync(f);
    if (!st.isFile() || st.size > HomeJournal.MAX_SHOT_BYTES) return null;
    return { path: f, day: HomeJournal.dayOf(st.mtimeMs) };
  } catch {
    return null;
  }
});
// Les et lagret skjermbilde som data:-URL. Bare stier som ligger i et prosjekt for dette spillet leses.
ipcMain.handle('home-shot-read', (_e, gameId, p) => HomeJournal.readShot(store.data.homeJournal, gameId, p));
// Delete sample rows in memory. A typed value always starts from the real store.
ipcMain.handle('set-progress', (_e, gameId, value) => {
  const now = Date.now();
  if (value?.area) { // districts typed by the user (#71): a typed district starts from the real store, a removed sample district only in memory
    const sample = demo.withDemoData(store.data, settings.read(store.data).demo, now).areas?.[gameId];
    const next = GameProgress.editAreas(store.data.progress, sample && (areasPreview[gameId] || sample), areaGames, gameId, value.area, kindIdsOf(gameId), now);
    if (!next) return false;
    if (next.preview) areasPreview[gameId] = next.preview; else delete areasPreview[gameId];
    if (next.all !== store.data.progress) {
      store.data.progress = next.all;
      store.save();
    }
    push();
    return true;
  }
  const sample = demo.withDemoData(store.data, settings.read(store.data).demo, now).progress;
  const preview = sample && (progressPreview || sample[gameId]);
  const next = GameProgress.editProgress(store.data.progress, preview, progressGames, gameId, value, now, progressRegions);
  if (!next) return false;
  progressPreview = next.preview;
  if (next.all !== store.data.progress) {
    store.data.progress = next.all;
    store.save();
  }
  push();
  return true;
});

// Session plan (Sessions › Plan): hele planen for ett spill. Rensingen ligger i electron/sessionplan.cjs (delt med src/sessionPlan.js).
ipcMain.handle('set-session-plan', (_e, gameId, value) => {
  const next = SessionPlan.applySessionPlan(store.data.sessionPlan, games, gameId, demo.stripDemoSessionPlan(value, store.data.sessionPlan, gameId, settings.read(store.data).demo));
  if (!next) return;
  store.data.sessionPlan = next;
  store.save();
});
// Sjekkliste: kryss av/fra én oppgave. Validering og periodenøkler ligger i electron/checklist.cjs (delt med src/checklist.js).
ipcMain.handle('set-check', (_e, gameId, itemId, checked) => {
  const next = Checklist.applyCheck(store.data.checklist, games, gameId, itemId, checked, Date.now());
  if (!next) return false;
  store.data.checklist = next;
  store.data.sessionPlan = SessionPlan.stampCheck(store.data.sessionPlan, games, gameId, itemId, checked, Date.now());
  store.save();
  return true;
});
// Update day: kryss av/fra ett punkt for en versjon. Validering i electron/updateday.cjs (delt med src/updateDay.js).
ipcMain.handle('set-update-day', (_e, gameId, version, itemId, done) => {
  const next = UpdateDay.applyTick(store.data.updateDay, games, gameId, version, itemId, done);
  if (!next) return false;
  store.data.updateDay = next;
  store.save();
  return true;
});
// Livestream day: lagrer koder og reveals for én versjon. Validering i electron/livestream.cjs (delt med src/livestream.js).
ipcMain.handle('set-livestream', (_e, gameId, version, board) => {
  const next = Livestream.applyBoard(store.data.livestream, games, gameId, version, demo.stripDemoLivestream(board));
  if (!next) return false;
  store.data.livestream = next;
  store.save();
  return true;
});
// Season board: lagrer hele verdien for ett spill. Validering i electron/seasonboard.cjs (delt med src/seasonBoard.js), demo-rader strippes.
ipcMain.handle('set-season-board', (_e, gameId, value) => {
  const next = SeasonBoard.applyBoard(store.data.seasonBoard, games.map((g) => g.id), gameId, demo.stripDemoSeasonBoard(value));
  if (!next) return false;
  store.data.seasonBoard = next;
  store.save();
  return true;
});
// Season board: én endring om gangen ({ op: 'toggleTodo', id, day } osv., se electron/seasonboard.cjs). Main bruker den på den lagrede
// verdien, så to raske endringer aldri bygger på en gammel kopi. Svarer med hele den lagrede verdien for spillet, ellers false.
ipcMain.handle('change-season-board', (_e, gameId, op) => {
  // Remove decided on the stored state: more to-dos stored than the page showed means nothing is deleted, the page must confirm again.
  const confirm = SeasonBoard.removeNeedsConfirm(store.data.seasonBoard, gameId, op);
  if (confirm) return { confirm, seen: SeasonBoard.storedTodoIds(store.data.seasonBoard, gameId, op.id), seasonBoard: store.data.seasonBoard[gameId] }; // the stored board too, so the page can show what it would delete
  const next = SeasonBoard.applyBoardOp(store.data.seasonBoard, games.map((g) => g.id), gameId, op);
  if (!next) return false;
  store.data.seasonBoard = next;
  store.save();
  return { seasonBoard: next[gameId] };
});
// Stamina (resin m.m.): sist leste verdi og når den ble lest. Tom verdi fjerner. Validering i electron/stamina.cjs.
ipcMain.handle('set-stamina', (_e, gameId, value, explicit) => {
  const res = ResinLog.setManual(store.data, games, gameId, demo.stripDemoStamina(value, store.data.stamina?.[gameId], gameId, settings.read(store.data).demo, Date.now(), explicit === true));
  if (!res) return false;
  store.data.stamina = res.stamina;
  // A typed-in value is also a reading (history is kept when the value is cleared).
  if (res.resinLog) store.data.resinLog = res.resinLog;
  store.save();
  return true;
});
// Cooldowns: start en timer ("Started now" med en lengde), "Collected", eller fjern (action null). Validering i electron/cooldowns.cjs.
ipcMain.handle('set-cooldown', (_e, gameId, id, action) => {
  const now = Date.now();
  const next = Cooldowns.applyCooldown(Cooldowns.read(store.data.cooldowns, games, now), games, gameId, id, action, now);
  if (!next) return false;
  store.data.cooldowns = next;
  store.save();
  // Removal uses the timestamp assigned here, not the optimistic renderer timestamp.
  if (action?.add) push();
  return true;
});
ipcMain.handle('set-pass', (_e, gameId, passId, change) => {
  const now = Date.now();
  const sample = settings.read(store.data).demo && !Object.keys(store.data.passes).length;
  const data = sample ? (samplePasses ?? demo.passes(now)) : store.data.passes;
  const next = Passes.changePass(data, sample, games, gameId, passId, change, now);
  if (!next) return false;
  if (next.demo) samplePasses = next.passes;
  else {
    samplePasses = null;
    store.data.passes = next.passes;
    store.save();
  }
  push();
  return true;
});
// Daily check-in: marker eller fjern bare dagens dag (main regner ut nøkkelen, rendereren sender ingen dag). Se electron/checkin.cjs.
ipcMain.handle('set-checkin', (_e, gameId, done) => {
  const next = Checkin.applyCheckin(store.data.checkin, games, gameId, done, Date.now());
  if (!next) return false;
  store.data.checkin = next;
  store.save();
  return true;
});
// Gear: validate manual weapons, artifact ownership, worn pieces, and removing a piece or the newest run against stored data.
ipcMain.handle('set-gear', (_e, gameId, value) => {
  const change = Gear.rendererChange(store.data.gear, games, gameId, value, store.data.owned?.[gameId]);
  if (!change) return false;
  store.data.gear = change.gear;
  store.save();
  return change.reply;
});
// Bag counts: et heltall lagrer tallet for hånd, null fjerner det, 'dismiss' fjerner bare den holdte verdien (electron/bag.cjs).
ipcMain.handle('set-bag', (_e, gameId, id, value) => {
  if (typeof id !== 'string' || !materialIds.has(id)) return false;
  // Demo rows are shown only for Genshin (electron/demo.cjs); never save a change made on them.
  if (Bag.showsDemo(store.data.bag, gameId, settings.read(store.data).demo && gameId === 'genshin')) return false;
  const next = Bag.setCount(store.data.bag, games.map((g) => g.id), gameId, id, value, Date.now());
  if (!next) return false;
  store.data.bag = next;
  store.save();
  return true;
});
// First clear: only main assigns permanent IDs, timestamps and saved team members.
ipcMain.handle('set-endgame-target', (_e, gameId, value) => {
  const next = EndgameLog.saveTarget(store.data.endgameLog, games, gameId, value, Date.now(), store.data.teams?.[gameId]);
  if (!next) return false;
  store.data.endgameLog = next;
  store.save();
  push();
  return true;
});
// Endgame results: { confirm: at, mode } og { remove: at, mode } (electron/endgame-log.cjs). Skanneren er den eneste som legger til resultater.
ipcMain.handle('set-endgame-run', (_e, gameId, value) => {
  // Never apply a demo action to a stored log.
  if (settings.read(store.data).demo && !EndgameLog.hasRuns(store.data.endgameLog, gameId)) return false;
  const next = EndgameLog.applyRun(store.data.endgameLog, games.map((g) => g.id), gameId, value);
  if (!next) return false;
  store.data.endgameLog = next;
  store.save();
  return true;
});
// Daily reads: "Use this read" (true) or "Dismiss" (false) for the held read of one kind (electron/daily-read.cjs). A full read ticks the checklist.
ipcMain.handle('daily-read-resolve', (_e, gameId, kind, use) => {
  const now = Date.now();
  const next = Daily.resolveHeld(store.data.dailyRead, games.map((g) => g.id), gameId, kind, use);
  if (!next) return false;
  store.data.dailyRead = next;
  if (use && kind === 'commissions' && gameId === 'genshin') tickDaily(next.genshin?.commissions, now);
  store.save();
  push();
  return true;
});
// Collections: { cat, have, total } for ett spill (electron/dex.cjs). Lagrer aldri demo-rader.
ipcMain.handle('set-dex', (_e, gameId, value) => {
  const game = games.find((g) => g.id === gameId);
  if (!game?.collections?.categories?.length) return false;
  // Sample rows are never in store.data.dex, so a typed count on a sample page saves only that category. The page keeps +1/-1 off for samples.
  // { cat, by } steps the stored count; { cat, have, total } types one. Main answers with the whole saved table, so the page shows
  // what is on disk and never builds a count from its own, possibly stale, copy.
  const next = (value && value.by !== undefined ? Dex.stepCount : Dex.setCount)(store.data.dex, game, value, Date.now());
  if (!next) return false;
  store.data.dex = next;
  store.save();
  return { dex: Dex.cleanAll(store.data.dex, games) };
});
// Collections: én lesing per knappetrykk av spillvinduet. Svarer { ok, status, saved, error }; ingenting lagres uten at lesingen er sikker.
ipcMain.handle('read-dex', async (_e, gameId) => {
  const fail = (error) => ({ ok: false, status: 'none', saved: [], error });
  const game = games.find((g) => g.id === gameId);
  const c = game?.collections;
  if (!c?.categories?.length || c.reader !== true) return fail('Screen reading is off for this page.');
  if (!settings.read(store.data).scanner) return fail('Screen reading is off in Settings.');
  if (!tracker?.running.has(gameId)) return fail(`${game.name} is not running.`);
  if (!scanner) return fail('The scanner is not available.');
  if (scanner.busy) return fail('The scanner is busy. Try again in a moment.');
  const session = scanner.session;
  const isCurrent = () => session === scanner.session;
  const frame = await captureWindow(c.window, isCurrent);
  if (!isCurrent()) return fail('Screen reading cancelled.');
  if (!frame) return fail('Could not find the game window.');
  const read = await scanner.once('dexHome', frame);
  if (!isCurrent()) return fail('Screen reading cancelled.');
  if (!read) return fail('The scanner is busy. Try again in a moment.');
  const out = Dex.applyRead(store.data.dex, game, ScanHud.parseDexHome(read.text, read.words, c.categories), Date.now());
  if (!out) return fail('Could not read this screen.');
  if (out.all !== store.data.dex) { store.data.dex = out.all; store.save(); push(); }
  return { ok: true, status: out.status, saved: out.saved, error: '' };
});
ipcMain.handle('set-char-note', (_e, gameId, value) => {
  const next = CharNotes.ownedChange(store.data, knownCharacters, gameId, value, Date.now());
  if (!next) return false;
  store.data.charNotes = next;
  store.save();
  return true;
});

ipcMain.handle('set-breaks', (_e, action) => {
  if (settings.read(store.data).demo) return false;
  const now = Date.now();
  const played = Breaks.playedToday(store.data.sessions, Object.keys(store.data.active).length, now);
  const next = Breaks.applyBreaks(store.data.breaks, breakIds(), action, Breaks.localDay(now), played);
  if (!next) return false;
  store.data.breaks = next;
  store.save();
  push();
  return true;
});
// Records › Played log: { status?, finishedOn?, rating?, at? } eller null for å fjerne. Lagrer aldri demo-rader.
ipcMain.handle('set-played', (_e, gameId, value) => {
  if (settings.read(store.data).demo && !Object.keys(store.data.played || {}).length) return false;
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const next = Played.applyPlayed(store.data.played, games, gameId, value, today);
  if (!next) return false;
  store.data.played = next;
  store.save();
  return true;
});
// Game shelf: { status, until?, kept? } per spill. Lagres alltid mot det lagrede objektet, så demo-status aldri havner i dataene.
ipcMain.handle('set-shelf', (_e, gameId, value) => {
  const next = Shelf.applyShelf(store.data.shelf, games, gameId, value, Date.now());
  if (!next) return false;
  store.data.shelf = next;
  store.save();
  return true;
});
// Welcome back: "Mark as caught up" lagrer bare et tidspunkt per spill.
ipcMain.handle('set-welcome', (_e, gameId, at) => {
  const next = Welcome.applyWelcome(store.data.welcome, games, gameId, at, Date.now());
  if (!next) return false;
  store.data.welcome = next;
  store.save();
  return true;
});
// Byggemål for én figur: { stat: { min?, max? } }. Tom eller ugyldig fjerner målene (validering i electron/targets.cjs).
ipcMain.handle('set-targets', (_e, gameId, charId, targets) => {
  if (!games.some((g) => g.id === gameId)) return false;
  const all = Targets.applyTargets(store.data.targets, gameId, charId, targets);
  if (!all) return false;
  store.data.targets = all;
  store.save();
  return true;
});
// Profil: navn, avatar, banner, favoritter og UID-er. Valideres mot eide figurer (ekte data, aldri demo) i electron/profile.cjs.
ipcMain.handle('set-profile', (_e, value) => {
  const next = Profile.applyProfile(store.data.profile, games, store.data.owned, value);
  if (!next) return false;
  store.data.profile = next;
  store.save();
  return true;
});
// Pins, nylig besøkt og favorittspill. Hele objektet renses i electron/pins.cjs.
ipcMain.handle('set-pins', (_e, value) => {
  const next = Pins.applyPins(store.data.pins, games, value);
  if (!next) return false;
  store.data.pins = next;
  store.save();
  return true;
});
ipcMain.handle('set-seasons', (_e, year, value, fromSample) => {
  if (!seasons.write(store, settings.read(store.data).demo, year, value, fromSample)) return false;
  push();
  return true;
});
// Kalendernotat for én dag ("YYYY-MM-DD"). Tom tekst sletter notatet.
ipcMain.handle('set-note', (_e, day, text) => {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || typeof text !== 'string') return;
  const notes = { ...(store.data.notes || {}) };
  const clean = text.trim().slice(0, 200);
  if (clean) notes[day] = clean;
  else delete notes[day];
  store.data.notes = notes;
  store.save();
});
// Test-varsel fra Innstillinger: går utenom reglene, men bare når varsler er slått på.
ipcMain.handle('notify-test', () => {
  if (!settings.read(store.data).notify || !Notification.isSupported()) return false;
  show({ title: 'Atlas notifications are on', body: 'This is how they look.' });
  return true;
});
// Fra tray-panelet: åpne hovedvinduet (på en gitt side) og skjul panelet.
ipcMain.handle('open-main', (_e, hash) => { panel?.hide(); createWindow(TrayPanel.openHash(hash)); });
// gamePaths må peke på spillets egen programfil (samme sjekk som pick-game-path), ellers kunne rendereren lagre hvilken som helst .exe.
ipcMain.handle('set-setting', (_e, key, value) => { if (key === 'gamePaths' && !Round.pathsMatch(games, value)) return; return change(key, value); });
// Daily round (idé 147). Main leser filen fra innstillingene selv; rendereren sender aldri en sti.
// shell.openPath uten argumenter er den eneste måten et spill startes på, og bare herfra.
const roundIds = (fallback) => {
  const ids = games.filter((g) => g.checklist).map((g) => g.id);
  // The renderer's order only lists shown games (hidden/shelved ones are dropped there, src/round.js), so it also limits the saved order.
  const shown = Round.validOrder(fallback) ? fallback : null;
  const saved = settings.read(store.data).roundOrder.filter((id) => ids.includes(id) && (!shown || shown.includes(id)));
  if (saved.length) return saved;
  return Round.validOrder(fallback) ? fallback.filter((id) => ids.includes(id)) : ids; // standardrekkefølgen regnes ut i rendereren (src/round.js)
};
async function launchGame(id) {
  const file = Round.launchFile(games.find((g) => g.id === id), settings.read(store.data).gamePaths); // sjekkes rett før openPath, også for stier lagret tidligere
  if (!file) { if (settings.read(store.data).gamePaths[id]) round = Round.fail(round, id); return; }
  let err = 'missing';
  try { if (fs.existsSync(file)) err = await shell.openPath(file); } catch (e) { err = String(e); }
  if (err) round = Round.fail(round, id);
}
ipcMain.handle('round', async (_e, action, gameId, order) => {
  const now = Date.now();
  round = Round.forToday(round, now);
  if (action === 'start') {
    const ids = roundIds(order);
    if (!ids.length) return { ok: false };
    round = Round.start(ids, tracker?.running || new Set(), now);
    const first = round.launch;
    delete round.launch;
    if (first) await launchGame(first);
  } else if (action === 'launch') {
    if (!Round.canLaunch(round, gameId)) return { ok: false };
    const g = round.games.find((x) => x.id === gameId);
    if (g.status === 'failed') round = { ...round, games: round.games.map((x) => (x.id === gameId ? { ...x, status: 'current' } : x)) };
    await launchGame(gameId);
  } else if (action === 'skip') {
    if (!Round.canSkip(round, gameId)) return { ok: false };
    round = Round.skip(round, now, gameId ?? undefined, tracker?.running || new Set());
  }
  else if (action === 'end') round = Round.end(round, now);
  else return { ok: false };
  push();
  return { ok: true };
});
ipcMain.handle('pick-game-path', async (_e, gameId) => {
  const game = games.find((g) => g.id === gameId);
  if (!game) return { ok: false, error: 'Unknown game.' };
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Program', extensions: ['exe'] }] });
  if (r.canceled || !r.filePaths[0]) return { ok: false };
  if (!Round.pathMatches(game, r.filePaths[0])) return { ok: false, error: `That is not the game's own program file. Pick ${game.processes[0]}.` };
  change('gamePaths', { ...settings.read(store.data).gamePaths, [gameId]: r.filePaths[0] });
  return { ok: true };
});

// Level, cons og talents lagt inn for hånd på karaktersiden (id = karakter-id, f.eks. 'mualani').
ipcMain.handle('set-manual', (_e, id, values) => {
  const ok = typeof id === 'string' && scanner ? scanner.setManual(id, values) : false;
  // Rettet for hånd: husk ingen gamle valg for de feltene, og lukk åpne saker (idé 74).
  if (ok && values && typeof values === 'object') {
    let next = store.data.review;
    for (const f of ['level', 'cons', 'talents']) if (values[f] != null) next = Review.forget(next, id, f);
    if (next !== store.data.review) { store.data.review = next; store.save(); push(); }
  }
  return ok;
});
// Låse eller "Keep mine" for en verdi du la inn for hånd (idé 77).
ipcMain.handle('set-manual-meta', (_e, id, meta) => (typeof id === 'string' && scanner ? scanner.setMeta(id, meta) : false));
// "Use scanner's value": din verdi for ett felt fjernes.
ipcMain.handle('use-scanned', (_e, id, field) => (typeof id === 'string' && typeof field === 'string' && scanner ? scanner.useScanned(id, field) : false));
// Restore: finner raden selv, så rendereren ikke kan sende en vilkårlig verdi.
ipcMain.handle('restore-value', (_e, id, at, field) => {
  if (typeof id !== 'string' || !Number.isFinite(at) || typeof field !== 'string' || !scanner) return false;
  const entry = (ValueHist.read(store.data.valuehist)[id] || []).find((e) => e.at === at && e.field === field);
  if (!entry || entry.from === null || !ValueHist.EDITABLE.includes(field)) return false;
  return scanner.restore(id, field, entry.from);
});
// Review misreads: velg, skriv inn eller hopp over (value null). Skanningen oppdateres først; feiler den, blir saken liggende.
ipcMain.handle('review-resolve', (_e, id, value) => {
  if (typeof id !== 'string' || !scanner) return { ok: false, error: 'The scanner is not available.' };
  const r = Review.resolve(store.data.review, id, value === undefined ? null : value);
  if (!r.ok) return { ok: false, error: r.error };
  try {
    if (value !== null && value !== undefined && !scanner.resolveField(r.item.char, r.item.field, value, r.item.raw)) return { ok: false, error: 'That value cannot be saved for this character yet.' };
  } catch {
    return { ok: false, error: 'Could not save. Try again.' };
  }
  store.data.review = r.review;
  store.save();
  push();
  return { ok: true };
});
// Utsnittet av en usikker verdi, bare fra minnet (aldri lagret på disk); null etter en omstart.
ipcMain.handle('review-crop', (_e, id) => (typeof id === 'string' && scanner ? scanner.crops.get(id) || null : null));
// Scanner › Health: én lesing uten å lagre noe, og tømming av skannerloggen (med bekreftelse).
ipcMain.handle('scan-test', async (_e, gameId) => {
  const off = (error) => ({ ok: false, screen: null, char: null, name: '', fields: [], error });
  const s = typeof gameId === 'string' && Object.hasOwn(scanners, gameId) ? scanners[gameId] : null;
  if (!s) return off('The scanner is not available.');
  if (!settings.read(store.data).scanner) return off('Read character screens is off.');
  if (!tracker?.running.has(gameId)) return off(`${s.game.short} is not running.`);
  return s.probe();
});
ipcMain.handle('clear-scanlog', async (_e, gameId) => {
  if (typeof gameId !== 'string' || !games.some((g) => g.id === gameId)) return false;
  const n = ScanLog.forGame(ScanLog.read(store.data.scanlog), gameId).entries.length;
  if (!n) return false;
  const r = await dialog.showMessageBox(win, {
    type: 'warning', buttons: ['Cancel', 'Clear log'], defaultId: 0, cancelId: 0, title: 'Clear scanner log',
    message: `Clear all ${n} scanner log entries?`,
    detail: 'Your scanned characters and their history are kept. Only the log of reads is emptied.',
  });
  if (r.response !== 1) return false;
  store.data.scanlog = { entries: ScanLog.read(store.data.scanlog).entries.filter((e) => e.game !== gameId) };
  store.save();
  push();
  return true;
});
// Egne spill: main validerer alt på nytt (checkEntry), lagrer, bygger spillisten og sier fra til tracker og vindu.
// Demospillet finnes bare i minnet: det kan ikke redigeres eller fjernes, og det lagres aldri.
function saveCustomGames() {
  store.save();
  rebuildGames();
  tracker?.setGames(games);
  push();
}
// Bare lagrede spill kan endres eller fjernes: demospillet ligger ikke i store.data, så det avvises som ukjent.
ipcMain.handle('custom-game:add', (_e, input) => {
  const r = CustomGames.add(store.data, builtIn, games, input, Date.now());
  if (r.ok) {
    store.data.settings = { ...store.data.settings, disabledGames: GameIds.forgetDisabled(settings.read(store.data).disabledGames, r.id) }; // et nytt spill starter alltid som sporet
    saveCustomGames();
  }
  return r;
});
ipcMain.handle('custom-game:edit', (_e, id, input) => {
  const r = CustomGames.edit(store.data, builtIn, games, id, input);
  if (r.ok) saveCustomGames();
  return r;
});
ipcMain.handle('custom-game:remove', async (_e, id) => {
  const old = typeof id === 'string' ? CustomGames.cleanCustomGames(store.data.customGames, builtIn).find((e) => e.id === id) : null;
  if (!old) return false;
  const r = await dialog.showMessageBox(win, {
    type: 'warning', buttons: ['Remove', 'Cancel'], defaultId: 1, cancelId: 1, title: 'Remove game',
    message: `Remove ${old.name}?`,
    detail: 'Its play history stays in your data file. Adding the game again with the same name brings it back.',
  });
  if (r.response !== 0) return false;
  if (!CustomGames.remove(store.data, builtIn, id, Date.now())) return false;
  saveCustomGames();
  return true;
});
// Finn installerte spill (spec 68): skanner bare når brukeren trykker. Stier blir i main; vinduet får nøkler og korte mappetekster.
let lastScan = null;
let scanSeq = 0;
ipcMain.handle('installed:scan', async () => {
  if (SHOT) { lastScan = null; return demo.INSTALLED; } // skjermbilder bruker aldri den ekte disken
  const scanId = ++scanSeq;
  lastScan = null; // valg fra en tidligere skanning kan ikke treffe mens denne går
  const result = await Installed.scan({ fsp: fs.promises, env: process.env, platform: process.platform, now: Date.now, games, scanId });
  if (scanId === scanSeq) lastScan = result; // en eldre skanning som blir ferdig sist overskriver aldri en nyere
  return result;
});
ipcMain.handle('installed:add', (_e, rows) => {
  if (SHOT) return { added: [], skipped: (Array.isArray(rows) ? rows : []).map((r) => ({ key: String(r?.key), error: 'demo' })) };
  const r = Installed.addPicked(store.data, builtIn, games, lastScan, rows, Date.now());
  if (r.added.length) {
    let disabled = settings.read(store.data).disabledGames;
    for (const id of r.added) disabled = GameIds.forgetDisabled(disabled, id);
    store.data.settings = { ...store.data.settings, disabledGames: disabled };
    saveCustomGames();
  }
  return r;
});
ipcMain.handle('check-update', () => updater?.check());
ipcMain.handle('install-update', () => updater?.install());
// Feilloggen: rendereren melder feil (validert i errorlog.cjs), Settings leser og tømmer.
ipcMain.handle('log-error', (_e, kind, message, stack, where) => ErrorLog.logRendererError(errors, pushSoon, kind, message, stack, where));
ipcMain.handle('errors', () => errors?.list || []);
ipcMain.handle('clear-errors', () => { errors?.clear(); push(); return true; });
ipcMain.handle('open-data-folder', () => shell.showItemInFolder(store.file));
// Idea 78: eksport og import (logikken ligger i electron/transfer.cjs).
const MAX_IMPORT = 50 * 1024 * 1024;
let pendingImport = null; // fila som er lest og vist i forhåndsvisningen
const nameOfGame = (id) => games.find((g) => g.id === id)?.name || id;
const nameOfChar = CharNames.makeNameOf(() => scanner?.data);
// Bare ekte data: store.data og skannede karakterer. Demo finnes aldri her.
const currentData = () => ({ data: store.data, builds: scanner ? scanner.chars : {}, settings: settings.read(store.data) });
ipcMain.handle('export-atlas', async (_e, scope) => {
  if (!Transfer.SCOPES.includes(scope)) return false;
  const r = await dialog.showSaveDialog(win, {
    defaultPath: Transfer.fileName(Date.now(), Transfer.EXT, scope),
    filters: [{ name: 'Atlas export', extensions: [Transfer.EXT] }, { name: 'JSON', extensions: ['json'] }],
  });
  if (r.canceled || !r.filePath) return false;
  const cur = currentData();
  const file = Transfer.buildExport({ ...cur, version: app.getVersion(), scope });
  fs.writeFileSync(r.filePath, JSON.stringify(file, null, 2));
  return true;
});
// Bilde av valgte karakterkort (idé 88): fanger bare arket, åpner lagre-dialog og skriver PNG-en brukeren velger.
ipcMain.handle('export-image', async (_e, gameId, rect) => {
  const name = Capture.fileName(gameId, games.map((g) => g.id), Date.now());
  const [width, height] = win.getContentSize();
  const fit = Capture.fitRect(rect, { width, height });
  if (!name) return { saved: false, reason: 'game' };
  if (!fit) return { saved: false, reason: 'offscreen' };
  const { clipped, ...area } = fit;
  const image = await win.webContents.capturePage(area);
  const r = await dialog.showSaveDialog(win, { defaultPath: name, filters: [{ name: 'PNG image', extensions: ['png'] }] });
  if (r.canceled || !r.filePath) return { saved: false, reason: 'canceled' };
  fs.writeFileSync(r.filePath, image.toPNG());
  return { saved: true, clipped };
});
ipcMain.handle('export-csv', async () => {
  const r = await dialog.showSaveDialog(win, { defaultPath: Transfer.fileName(Date.now(), 'csv'), filters: [{ name: 'CSV', extensions: ['csv'] }] });
  if (r.canceled || !r.filePath) return false;
  fs.writeFileSync(r.filePath, Transfer.sessionsCsv(store.data.sessions, nameOfGame));
  return true;
});
function loadImport(text, name) {
  const r = Transfer.parse(text);
  pendingImport = r.ok ? r.file : null;
  return r.ok ? { ok: true, name, preview: Transfer.preview(r.file, currentData(), { nameOf: nameOfChar }) } : { ok: false, name, error: r.error };
}
ipcMain.handle('import-pick', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Atlas export', extensions: [Transfer.EXT, 'json'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const f = r.filePaths[0];
  try {
    if (fs.statSync(f).size > MAX_IMPORT) return { ok: false, name: path.basename(f), error: 'This file is too large to be an Atlas export.' };
    return loadImport(fs.readFileSync(f, 'utf8'), path.basename(f));
  } catch {
    return { ok: false, name: path.basename(f), error: 'The file could not be read.' };
  }
});
// Fil dratt inn i vinduet: teksten kommer fra vinduet, men sjekkes på samme måte.
ipcMain.handle('import-text', (_e, text, name) => {
  if (typeof text !== 'string' || text.length > MAX_IMPORT) return { ok: false, name: '', error: 'This file is too large to be an Atlas export.' };
  return loadImport(text, typeof name === 'string' ? name.slice(0, 120) : '');
});
ipcMain.handle('import-cancel', () => { pendingImport = null; });
ipcMain.handle('import-apply', async (_e, opts) => {
  const o = Transfer.cleanOpts(opts);
  if (!pendingImport || !o) return false;
  if (o.mode === 'replace') {
    const r = await dialog.showMessageBox(win, {
      type: 'warning', buttons: ['Cancel', 'Replace'], defaultId: 0, cancelId: 0, title: 'Replace everything',
      message: 'Replace your data with the file?',
      detail: 'Everything the file contains replaces what is on this PC. A copy of your current data is saved next to it first.',
    });
    if (r.response !== 1) return false;
  }
  const result = Transfer.merge(pendingImport, currentData(), o);
  store.flush();
  try { fs.copyFileSync(store.file, store.file.replace(/\.json$/, '.before-import.json')); } catch { /* sikkerhetskopi er best effort */ }
  store.applyImport(result.data);
  if (result.settings) for (const [k, v] of Object.entries(result.settings)) settings.write(store.data, k, v);
  if (result.settings && Servers.needsGamesRebuild(Object.keys(result.settings))) rebuildGames();
  if (result.builds && scanner) { scanner.save(result.builds); scanner.chars = result.builds; recordHistory(); }
  store.flush();
  pendingImport = null;
  tracker?.tick();
  push();
  return result.counts;
});
// Backup: daglig og før oppdateringer (electron/backup.cjs). Skriver dataene til disk først.
function runBackup(kind = null) {
  const dir = app.getPath('userData');
  const opts = { version: app.getVersion() };
  store.flush();
  history?.save?.();
  const made = kind ? [Backup.create(dir, kind, opts)].filter(Boolean) : Backup.auto(dir, opts);
  backups = Backup.list(dir);
  if (made.length) push();
  return made;
}
ipcMain.handle('backup-now', () => runBackup('manual').length > 0);
ipcMain.handle('open-backups-folder', () => {
  const dir = path.join(app.getPath('userData'), Backup.DIR);
  fs.mkdirSync(dir, { recursive: true });
  shell.openPath(dir);
});
// Atlas storage (idé 163): measured from the disk on request. No IPC call takes a path.
const storageReport = () => Storage.usage(app.getPath('userData'), { pictures: app.getPath('pictures'), gameIds: games.map((g) => g.id) });
ipcMain.handle('storage-usage', async () => {
  if (SHOT) return demo.storage(Date.now());
  try { return await storageReport(); } catch (e) { console.error('storage', e); return null; }
});
ipcMain.handle('storage-clean', async () => {
  if (SHOT) return { ok: false };
  try {
    const r = await Storage.clean(app.getPath('userData'), { clearSession: async () => { await session.defaultSession.clearCache(); await session.defaultSession.clearCodeCaches({}); } });
    return { ...r, report: await storageReport() };
  } catch (e) { console.error('storage', e); return { ok: false }; }
});
ipcMain.handle('storage-delete-backup', async (_e, name) => {
  if (SHOT) return { ok: false };
  try {
    const r = Storage.deleteBackup(app.getPath('userData'), name);
    if (r.ok) { backups = Backup.list(app.getPath('userData')); push(); }
    return { ...r, report: await storageReport() };
  } catch (e) { console.error('storage', e); return { ok: false, reason: 'missing' }; }
});
const currentParts = () => ({ data: store.data, builds: scanner ? scanner.chars : undefined, history: history ? history.data : undefined, recovered: store.recovered });
const compareOpts = { nameOf: nameOfChar, gameName: nameOfGame };
ipcMain.handle('preview-restore', (_e, name) => {
  if (SHOT) return demo.restorePreview(Date.now()); // bare skjermbilder; aldri en ekte backup
  const bad = { ok: false, problems: [{ file: 'backup', reason: 'unreadable' }] };
  if (typeof name !== 'string' || !backups.some((x) => x.name === name)) return bad;
  const b = Backup.raw(app.getPath('userData'), name);
  if (b.error) return bad;
  return { ...Backup.compare(b, currentParts(), compareOpts), compared: Date.now() }; // leser bare: ingen flush, ingen skriving
});
ipcMain.handle('restore-backup', async (_e, name, opts) => {
  const b = backups.find((x) => x.name === name);
  if (!b) return false;
  const ok = await Backup.restoreFlow(app.getPath('userData'), name, {
    confirmed: opts?.confirmed === true, // forhåndsvisningen er bekreftelsen; bare da hoppes dialogen over
    fingerprint: opts?.confirmed === true ? String(opts.fingerprint || '') : undefined, // mangler den, regnes bekreftelsen som utdatert
    current: currentParts,
    compareOpts,
    confirm: async () => (await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: ['Cancel', 'Restore and restart'],
      defaultId: 0,
      cancelId: 0,
      title: 'Restore backup',
      message: `Restore the backup from ${new Date(b.at).toLocaleString()}?`,
      detail: 'Your current data is saved as a backup first, so you can go back. Atlas restarts afterwards.',
    })).response === 1,
    version: app.getVersion(),
    stop: () => { tracker?.stop(); store.flush(); store.cancel(); }, // åpne økter med i backupen av det som er nå
    resume: () => tracker?.start(), // gjenopprettingen feilet: fortsett som før
  });
  if (ok && ok.stale) return { stale: true, preview: { ...ok.preview, compared: Date.now() } };
  if (!ok) return false;
  app.relaunch();
  app.exit(0);
  return true;
});
// Sporingsregler (spec 206): hva reglene gjør med de siste 30 dagene. Bare lesing; null for et ugyldig utkast.
ipcMain.handle('track-rules-preview', (_e, draft) => {
  const keys = ['mergeGap', 'minSession', 'idleTimeout'];
  if (!draft || typeof draft !== 'object' || !keys.every((k) => settings.valid(k, draft[k]))) return null;
  const s = settings.read(store.data);
  const { sessions } = rawSessions(s);
  const clean = Object.fromEntries(keys.map((k) => [k, draft[k]]));
  return TrackRules.preview(sessions, { away: Away.cleanAway(store.data.away, store.data.sessions), idle: idleFor(sessions), journal: store.data.journal }, rulesOf(s), clean, Date.now());
});
ipcMain.handle('clear-history', async () => {
  const r = await dialog.showMessageBox(win, {
    type: 'warning',
    buttons: ['Cancel', 'Delete history'],
    defaultId: 0,
    cancelId: 0,
    title: 'Delete play history',
    message: `Delete all ${store.data.sessions.length} recorded sessions?`,
    detail: 'This cannot be undone. Owned characters and settings are kept. Export your data first if you want a copy.',
  });
  if (r.response !== 1) return false;
  store.data.sessions = [];
  store.data.away = {};
  store.data.idle = {};
  store.flush();
  push();
  return true;
});

async function screenshots() {
  // Skjermbilder bruker demo-data (standard på) og en egen, midlertidig datamappe.
  createWindow();
  await new Promise((r) => win.webContents.once('did-finish-load', r));
  const out = path.join(__dirname, '..', 'shots');
  fs.mkdirSync(out, { recursive: true });
  const snap = async (name, hash, w, h) => {
    win.setContentSize(w, h);
    await win.webContents.executeJavaScript(`location.hash=${JSON.stringify(hash)}`);
    await new Promise((r) => setTimeout(r, 1200));
    await win.webContents.executeJavaScript('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
    fs.writeFileSync(path.join(out, `${name}.png`), (await win.webContents.capturePage()).toPNG());
  };
  const routes = [['livestream', '#/game/genshin/versions/livestream'], ['home', '#/'], ['game', '#/game/genshin'], ['characters', '#/game/genshin/characters'], ['character', '#/game/genshin/characters/raiden-shogun'], ['banners', '#/game/genshin/banners'], ['hsr', '#/game/hsr'], ['petit-planet', '#/game/petit-planet'], ['nte', '#/game/nte'], ['exploration', '#/game/nte/exploration'], ['settings', '#/settings'], ['settings-interface', '#/settings/interface'], ['settings-tracking', '#/settings/tracking'], ['wrapped', '#/insights/wrapped'], ['insights', '#/insights/report'], ['insights-compare', '#/insights/compare'], ['records', '#/records'], ['hall-of-fame', '#/game/genshin/hall-of-fame'], ['records-hof', '#/records/hall-of-fame'], ['records-played', '#/records/played'], ['goals', '#/game/genshin/plan/goals'], ['goals-hsr', '#/game/hsr/plan/goals'], ['goals-new', '#/game/genshin/plan/goals/new'], ['profile', '#/profile'], ['collection', '#/game/genshin/collection'], ['settings-data', '#/settings/data'], ['endgame', '#/game/genshin/endgame'], ['shared-farming', '#/game/genshin/plan/sources'], ['odds', '#/game/genshin/pulls/odds'], ['odds-hsr', '#/game/hsr/pulls/odds'], ['update-day', '#/game/genshin/versions/update'], ['versions', '#/game/genshin/versions/timeline'], ['recap', '#/game/genshin/versions/recap'], ['spending', '#/game/genshin/pulls/spending'], ['session-plan', '#/game/genshin/journal/plan'], ['gear', '#/game/genshin/gear/artifacts'], ['gear-history', '#/game/genshin/gear/history'], ['savings', '#/game/genshin/pulls/savings'], ['prep', '#/game/genshin/plan/prep'], ['plan-upgrades', '#/game/genshin/plan/upgrades'], ['teams', '#/game/genshin/teams'], ['waste', '#/game/genshin/plan/waste'], ['today', '#/game/genshin/today'], ['scanner', '#/game/genshin/scanner/health'], ['scanner-activity', '#/game/genshin/scanner/activity'], ['scanner-review', '#/game/genshin/scanner/review'], ['character-history', '#/game/genshin/characters/mualani/history'], ['scan-status', '#/game/genshin/characters/scan-status'], ['friendship', '#/game/genshin/characters/friendship'], ['roster-gaps', '#/game/genshin/characters/gaps'], ['patch-changes', '#/game/genshin/characters/patch-changes'], ['shelf', '#/home/week'], ['bag', '#/game/genshin/plan/bag'], ['shift', '#/insights/shift'], ['first30', '#/insights/first30'], ['welcome', '#/'], ['home-journal', '#/game/petit-planet/home-journal'], ['collections', '#/game/petit-planet/collections'], ['select', '#/game/genshin/characters/select'], ['season-board', '#/game/petit-planet/board'], ['restore-preview', '#/settings/data/restore'], ['settings-storage', '#/settings/data/storage'], ['settings-resets', '#/settings/games/resets'], ['pair-hsr', '#/game/hsr/pulls/pair'], ['tray', '#/tray'], ['menu-icons', '#/game/genshin/endgame'], ['menu-icons-life', '#/game/petit-planet']];
  routes.push(['your-games', '#/settings/games'], ['custom-game', '#/game/u-hearthgrove-valley']);
  routes.push(['timeline', '#/insights/timeline']);
  routes.push(['roadmap', '#/insights/roadmap']);
  routes.push(['resolutions', '#/insights/resolutions']);
  routes.push(['game-week', '#/game/genshin/overview/week']);
  routes.push(['title', '#/game/genshin/pulls/savings']);
  for (const [w, h] of [[1280, 800], [900, 620]]) for (const [name, hash] of routes) await snap(`${name}-${w}`, hash, w, h);
  await snap('version-diary-tall', '#/home/week', 1280, 1500);
  await snap('version-diary-tall-900', '#/home/week', 900, 1500);
  await snap('game-tall', '#/game/genshin', 1280, 1700);
  // Rail at a glance (spec 168): one open card, reached by keyboard focus.
  win.focus(); win.webContents.focus(); // keyboard focus needs a focused window
  samplePasses = demo.railShotPasses(Date.now()); push(); // a second rail game has something waiting (only for these two shots)
  for (const [w, h] of [[1280, 800], [900, 620]]) {
    await snap(`rail-card-${w}`, '#/', w, h);
    await win.webContents.executeJavaScript(`document.querySelector('.rail a[href="#/game/genshin"]')?.focus({ focusVisible: true })`);
    await snap(`rail-card-${w}`, '#/', w, h);
    await win.webContents.executeJavaScript('document.activeElement?.blur()');
  }
  samplePasses = null; push();
  await snap('menu-short', '#/game/genshin/endgame', 1280, 560);
  await snap('menu-pick-900', '#/game/genshin/gear', 900, 620);
  await win.webContents.executeJavaScript("document.querySelector('.ws-pick > .btn').click()");
  await new Promise((r) => setTimeout(r, 300));
  fs.writeFileSync(path.join(out, 'menu-pick-open-900.png'), (await win.webContents.capturePage()).toPNG());
  await win.webContents.executeJavaScript("document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))");
  win.setContentSize(1280, 800);
  await win.webContents.executeJavaScript(`location.hash='#/game/genshin/endgame'`);
  await new Promise((r) => setTimeout(r, 800));
  await win.webContents.executeJavaScript(`[...document.querySelectorAll('.ws-menu .ws-label button')].find((b) => b.textContent.startsWith('Account'))?.click()`);
  await snap('menu-closed', '#/game/genshin/endgame', 1280, 800);
  for (const t of ['talents', 'constellations', 'materials', 'about']) await snap(`character-${t}`, `#/game/genshin/characters/raiden-shogun/${t}`, 1280, 1300);
  for (const t of ['talents', 'constellations']) await snap(`character-${t}-900`, `#/game/genshin/characters/raiden-shogun/${t}`, 900, 620);
  await snap('character-talents-short', '#/game/genshin/characters/raiden-shogun/talents', 1280, 800);
  await snap('character-tall', '#/game/genshin/characters/raiden-shogun', 1280, 1100);
  await snap('character-empty', '#/game/genshin/characters/furina', 1280, 800);
  // Ideas 85 and 87: shortcuts overlay and right-click menus.
  for (const [w, h] of [[1280, 800], [900, 620]]) {
    await snap(`shortcuts-${w}`, '#/', w, h);
    await win.webContents.executeJavaScript("window.dispatchEvent(new Event('atlas:shortcuts'))");
    await snap(`shortcuts-${w}`, '#/', w, h);
    await win.webContents.executeJavaScript("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
    await snap(`menu-char-${w}`, '#/game/genshin/characters', w, h);
    await win.webContents.executeJavaScript("document.querySelector('.cards .card').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 260 }))");
    await new Promise((r) => setTimeout(r, 300));
    fs.writeFileSync(path.join(out, `menu-char-${w}.png`), (await win.webContents.capturePage()).toPNG());
    await win.webContents.executeJavaScript("document.querySelector('.rail a[href=\"#/game/genshin\"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 30, clientY: 150 }))");
    await new Promise((r) => setTimeout(r, 300));
    fs.writeFileSync(path.join(out, `menu-game-${w}.png`), (await win.webContents.capturePage()).toPNG());
    await win.webContents.executeJavaScript("document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))");
  }
  await snap('character-scanned', '#/game/genshin/characters/mualani', 1280, 900);
  await snap('character-scanned-talents', '#/game/genshin/characters/mualani/talents', 1280, 900);
  await snap('settings-tall', '#/settings', 1280, 1300);
  await snap('home-tall', '#/', 1280, 1500);
  await snap('home-tall-900', '#/', 900, 1900);
  await snap('wrapped-month', `#/insights/wrapped/${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`, 1280, 1000);
  // Side menu values (spec 167), last because it ticks in the temporary shot store: one weekly tick ends "first run", both dailies stay open.
  await win.webContents.executeJavaScript("window.atlas.setCheck('genshin', 'bosses', true)");
  await win.webContents.executeJavaScript("window.dispatchEvent(new Event('focus'))"); // the window reads the state again
  await snap('menu-values-1280', '#/game/genshin', 1280, 1150);
  await snap('menu-values-900', '#/game/genshin', 900, 1150);
  await win.webContents.executeJavaScript("document.querySelector('.ws-pick > .btn')?.click()"); // small windows: the values are in the open list (#208)
  await snap('menu-values-900', '#/game/genshin', 900, 1150);
  if (process.argv.includes('--zoom')) {
    await snap('x', '#/', 1280, 800);
    win.webContents.setZoomFactor(2);
    await snap('cards-zoom', '#/game/genshin/characters', 1280, 800);
  }
  app.exit(0);
}

app.on('second-instance', () => { if (store) createWindow(); });
app.on('window-all-closed', () => { /* bli i systemstatusfeltet */ });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('before-quit', () => { clearInterval(notifyTimer); clearInterval(backupTimer); tracker?.stop(); banners?.stop(); eventFeed?.stop(); scanner?.stop(); });

app.whenReady().then(() => {
  if (!SHOT && app.isPackaged && preview.isPreview(app.getVersion())) {
    preview.seedFromStable(path.join(app.getPath('appData'), 'Atlas'), app.getPath('userData'));
  }
  // Backup før dataene lastes, så en ny versjon aldri rører en fil uten at det finnes en kopi.
  if (!SHOT) { try { Backup.auto(app.getPath('userData'), { version: app.getVersion() }); } catch (e) { console.error('backup', e); } }
  errors = new ErrorLog.ErrorLog(app.getPath('userData'), app.getVersion());
  app.on('child-process-gone', (_e, d) => { if (d.reason !== 'clean-exit' && d.reason !== 'killed') logError('crash', `${d.type} process ${d.reason} (exit code ${d.exitCode})`, d.type); });
  try {
    store = new Store(app.getPath('userData'));
  } catch (err) {
    console.error('Could not open profile', err);
    dialog.showErrorBox('Atlas could not open your profile',
      'Atlas stopped to protect your data. Check that your profile folder is accessible, then reopen Atlas.');
    return app.exit(1);
  }
  rebuildGames();
  registerGallery({
    ipcMain, games: () => games, fs: fs.promises, dialog, nativeImage, shell, pictures: app.getPath('pictures'),
    data: () => store.data,
    save: () => { store.save(); push(); },
    demo: id => settings.read(store.data).demo && id === 'genshin' ? demo.gallery(Date.now(), demoSessions) : [],
  });
  if (!SHOT) backups = Backup.list(app.getPath('userData'));
  else backups = demo.restoreBackups(Date.now()); // bare skjermbilder
  if (!SHOT) { store.data.visit = Visit.startVisit(store.data.visit, Date.now()); store.save(); }
  // Skjermbilder henter ikke (start() kalles ikke), så de bruker den innebygde kopien.
  banners = new Banners(app.getPath('userData'), (url) => net.fetch(url), push);
  eventFeed = new EventFeed(app.getPath('userData'), (url) => net.fetch(url), () => { archiveEvents(); push(); });
  Builds.removeStale(app.getPath('userData'));
  history = new History(app.getPath('userData'));
  if (SHOT) { round = demo.round(Date.now()); return screenshots().catch((e) => { console.error(e); app.exit(1); }); }
  const skip = (id) => {
    const s = settings.read(store.data);
    return s.paused || s.disabledGames.includes(id);
  };
  tracker = new Tracker(store, games, push, skip, () => powerMonitor.getSystemIdleTime());
  tracker.onTick = (running) => { const next = Round.tick(round, running, Date.now()); if (next !== round) { round = next; push(); } };
  tracker.start();
  notifyTimer = setInterval(notifyTick, 30_000);
  // Atlas står ofte på i dagevis i tray: sjekk hver time om dagens backup mangler.
  backupTimer = setInterval(() => { try { runBackup(); } catch (e) { console.error('backup', e); } }, 60 * 60 * 1000);
  updater = new Updater(push);
  updater.start();
  banners.start();
  archiveEvents();
  eventFeed.start();
  try {
    startScanners();
  } catch (e) {
    console.error('scanner', e); // uten skanner virker resten av appen som før
  }
  createTray();
  globalShortcut.register('Control+Alt+A', togglePanel);
  if (!HIDDEN) createWindow();
});
