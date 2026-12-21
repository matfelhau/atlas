import { useEffect } from 'react';
import SideMenu from '../SideMenu.jsx';
import { stats, hours, ago } from '../time.js';
import Characters from './Characters.jsx';
import Ranks from './Ranks.jsx';
import Overview from './Overview.jsx';
import Banners from './Banners.jsx';
import Plan from './Plan.jsx';
import MostUsed from './MostUsed.jsx';
import Teams from './Teams.jsx';
import TeamCheck from './TeamCheck.jsx';
import Versions from './Versions.jsx';
import Recap from './Recap.jsx';
import Journal from './Journal.jsx';
import Gallery from './Gallery.jsx';
import SessionPlan from './SessionPlan.jsx';
import HomeJournal from './HomeJournal.jsx';
import Savings from './Savings.jsx';
import { build as buildEvents } from '../events.js';
import Spending from './Spending.jsx';
import Luck from './Luck.jsx';
import Odds from './Odds.jsx';
import PullPlan from './PullPlan.jsx';
import Goals from './Goals.jsx';
import GameAchievements from './GameAchievements.jsx';
import Exploration from './Exploration.jsx';
import Endgame from './Endgame.jsx';
import ModeRuns from './ModeRuns.jsx';
import GearWeapons from './GearWeapons.jsx';
import { followSource } from '../gear.js';
import GearArtifacts from './GearArtifacts.jsx';
import GearRolls from './GearRolls.jsx';
import GameToday from './GameToday.jsx';
import Prep from './Prep.jsx';
import Reruns from './Reruns.jsx';
import Codex from './Codex.jsx';
import HallOfFame from './HallOfFame.jsx';
import Collection from './Collection.jsx';
import GameCollections from './GameCollections.jsx';
import Scanner from './Scanner.jsx';
import SeasonBoard from './SeasonBoard.jsx';
import RosterGaps from './RosterGaps.jsx';
import CharacterNotes from './CharacterNotes.jsx';
import PatchChanges from './PatchChanges.jsx';
import Character from './Character.jsx';
import { Column as PullsColumn } from './Pulls.jsx';
import { menuFor, resolve, pick } from '../workspace.js';
import { closedFor, toggleSection } from '../sideMenu.js';
import shared from '../../electron/sidemenu.cjs';
import { gameModule, features } from '../games/index.js';
import { pageKey, withLast } from '../overview.js';
import { isPinned } from '../pins.js';
import { listIsDemo, wishlistReal } from '../wishlistSync.js';
import { badge } from '../scanReview.js';
import { allConflicts } from '../valueHistory.js';
const { withClosed } = shared;

export default function Game({ game, tab, item, sub, state, setOwned, setRank, setObtained, setWishlist, setTeams, setTeamNeed, setLoadout, setTargets, setGear, setCharNote, setBag, setEndgameRun, setTarget, resolveDaily, setDex, setPlan, setSavings, setSpending, setGoals, toggleBoss, setJournal, setAway, setPulls, setUpdateDay, setLivestream, setSeasonBoard, setSessionPlan, setHomeJournal, setCheck, setCooldown, togglePin }) {
  const s = stats(state.sessions, game.id);
  const mod = gameModule(game.id);
  const feats = features(game);
  const route = resolve([tab, item, sub], game);
  const owned = state.owned[game.id] || [];
  const counts = { characters: owned.length, teams: state.teams?.[game.id]?.length, plan: state.plan?.[game.id]?.length, scanner: badge(state.review, allConflicts(state.manuals)) };
  const menu = menuFor(game, feats, counts);
  const { item: entry, view, section } = pick(menu, route);
  const current = entry?.key || 'overview';
  const closedMenu = closedFor(state.settings?.menuClosed, game.id);
  const toggleMenu = (key) => {
    const next = withClosed(state.settings?.menuClosed, game.id, toggleSection(menu, closedMenu, key));
    if (next) window.atlas.setSetting('menuClosed', next);
  };
  // Gamle fane-ruter (#/game/<id>/banners osv.) flyttes til ny plass.
  useEffect(() => { if (route.redirect) location.replace(route.redirect); }, [route.redirect]);
  // Husk siste side i dette spillet (Jump back in på Overview). Karakterside og oversikt huskes ikke.
  const lastKey = route.item ? null : pageKey(entry, view);
  const lastPage = state.settings?.lastPage;
  useEffect(() => {
    if (!lastKey || lastPage?.[game.id] === lastKey) return;
    const next = withLast(lastPage, game.id, lastKey);
    if (next) window.atlas.setSetting('lastPage', next);
  }, [lastKey, game.id, lastPage]);
  const setMine = (id, selected) => setOwned(game.id, id, selected);
  const wish = state.wishlist?.[game.id] || [];
  const setWish = (ids, picked) => setWishlist(game.id, ids, picked);

  // #/game/<spill>/characters/<id>/<fane>: egen side for én karakter.
  const char = current === 'characters' && route.item ? mod.find(route.item) : null;
  if (char && mod.loadDetails) return <Character key={char.id} game={game} c={char} tab={route.sub} owned={owned} setOwned={setMine} wish={wish} setWish={setWish} builds={state.builds?.[game.id]} history={state.history?.[game.id]} valuehist={state.valuehist} manual={state.manuals?.[char.id]} scannerOn={!!state.settings?.scanner} pinned={isPinned(state.pins, game.id, char.id)} togglePin={() => togglePin(game.id, char.id)} targets={state.targets?.[game.id]} setTargets={(id, t) => setTargets(game.id, id, t)} />;

  return (
    <div className="page game-page" style={{ '--accent': game.accent }}>
      <header className={game.focus ? 'banner full' : 'banner'}>
        <img src={game.art} alt="" style={game.focus ? { objectPosition: game.focus } : undefined} />
        <div className="banner-text">
          <h1>{game.name}</h1>
          <div className="banner-meta">
            {s.total ? <><b>{hours(s.total)}</b> played<i>·</i>Last played {/^(Today|Yesterday)$/.test(ago(s.last)) ? ago(s.last).toLowerCase() : ago(s.last)}</> : 'Not played yet'}
          </div>
        </div>
      </header>

      <div className="ws">
        <SideMenu menu={menu} current={current} label={`${game.name} sections`} closed={closedMenu} onToggle={toggleMenu} />
        <div className="ws-body">
          {entry && <div className="ws-head"><h2>{entry.label}</h2></div>}
          {entry?.views.length > 0 && (
            <div className="tabs">
              {entry.views.map((v) => <a key={v.key} href={v.href} className={v.key === view ? 'on' : ''} aria-current={v.key === view ? 'page' : undefined}>{v.label}</a>)}
            </div>
          )}

      {current === 'board' ? (
        <SeasonBoard game={game} value={state.seasonBoard?.[game.id]} setValue={(v) => setSeasonBoard(game.id, v)} />
      ) : current === 'gallery' ? (
        <Gallery key={game.id} gameId={game.id} mod={mod} state={state} />
      ) : current === 'characters' && view === 'ranks' ? (
        <Ranks key={game.id} game={game} state={state} mod={mod} setRank={setRank} />
      ) : current === 'characters' && view === 'gaps' ? (
        <RosterGaps gameId={game.id} mod={mod} owned={owned} builds={state.builds?.[game.id]}
          banners={state.banners?.[game.id]} last={state.banners?.[game.id + 'Last']} />
      ) : current === 'characters' && view === 'notes' ? (
        <CharacterNotes key={state.charNotesDemo === game.id ? 'sample' : 'owned'} sample={state.charNotesDemo === game.id} gameId={game.id} mod={mod} owned={owned} data={state.charNotes?.[game.id]} setCharNote={setCharNote} />
      ) : current === 'characters' && view === 'most-used' ? (
        <MostUsed key={game.id} gameId={game.id} mod={mod} owned={owned} teams={state.teams?.[game.id]} builds={state.builds?.[game.id]} sampleTeams={state.sampleTeams?.[game.id]} />
      ) : current === 'characters' && view === 'patch-changes' ? (
        <PatchChanges game={game} mod={mod} owned={owned} builds={state.builds?.[game.id]} demoRows={state.settings?.demo ? state.patchChangesDemo : null} />
      ) : current === 'characters' ? (
        <Characters gameName={game.short || game.name} wishDemo={listIsDemo(state, game.id)} wishReal={wishlistReal(state, game.id)} view={view} story={state.story?.[game.id]} storyDemo={state.storyDemo} key={route.item} gameId={game.id} mod={mod} query={view === 'story' ? item : char?.name ?? route.item} owned={owned} builds={state.builds?.[game.id]} setOwned={setMine} wish={wish} setWish={setWish} pins={state.pins} togglePin={(cid) => togglePin(game.id, cid)} teams={state.teams?.[game.id]} scannerOn={!!state.settings?.scanner} playing={(state.playing || []).includes(game.id)} />
      ) : current === 'plan' && view === 'goals' ? (
        <Goals breaks={state.breaks} game={game} mod={mod} feats={feats} sessions={s.list} owned={owned} goals={state.goals?.[game.id] || []} setGoals={(l) => setGoals(game.id, l)} goalId={route.item} />
      ) : current === 'plan' && view !== 'prep' ? (
        <Plan gameId={game.id} game={game} doubleDrops={state.doubleDrops} sample={state.doubleDropsDemo?.[game.id]} resinLog={state.resinLog?.[game.id]} view={view} mod={mod} plan={state.plan?.[game.id] || []} setPlan={(items) => setPlan(game.id, items)} builds={state.builds?.[game.id]} weekly={state.weeklyBosses?.[game.id]} reset={game.checklist?.reset} bag={state.bag?.[game.id]} bagAll={state.bag} scannerOn={!!state.settings?.scanner} setBag={setBag} />
      ) : current === 'achievements' ? (
        <GameAchievements game={game} mod={mod} progress={state.progress?.[game.id]} demo={state.progressDemo} />
      ) : current === 'exploration' ? (
        <Exploration game={game} progress={state.progress?.[game.id]} demo={(state.areasDemo || []).includes(game.id)} />
      ) : current === 'endgame' ? (
        <Endgame game={game} mod={mod} plan={state.plan?.[game.id] || []} weekly={state.weeklyBosses?.[game.id]} toggle={(bossId) => toggleBoss(game.id, bossId)} state={state} wish={wish} setWish={setWish} results={state.endgameLog?.[game.id]} scannerOn={!!state.settings?.scanner} setRun={setEndgameRun} targets={state.endgameLog?.[game.id]?.targets} setTarget={value => setTarget(game.id, value)} />
      ) : current === 'mode-runs' ? (
        <ModeRuns game={game} state={state} setModeRuns={window.atlas.setModeRuns} />
      ) : current === 'pulls' && view === 'savings' ? (
        <Savings game={game} wishlistDemo={(state.wishlistDemo || []).includes(game.id)} demoPulls={(state.pullsDemo || []).includes(game.id)} walletLog={state.walletLog?.[game.id]} mod={mod} value={state.pulls?.[game.id]} settings={state.savings?.[game.id]} setSettings={(v) => setSavings(game.id, v)} wishlist={wish} events={buildEvents(game.id, state.eventFeed?.[game.id], state.events?.[game.id])} />
      ) : current === 'plan' ? (
        <Prep game={game} mod={mod} value={state.pulls?.[game.id]} settings={state.savings?.[game.id]} wishlist={wish} plan={state.plan?.[game.id]} events={buildEvents(game.id, state.eventFeed?.[game.id], state.events?.[game.id])} />
      ) : current === 'gear' && view === 'weapons' ? (
        <GearWeapons game={game} mod={mod} builds={state.builds?.[game.id]} weapons={state.gear?.[game.id]?.weapons || []} setGear={setGear} />
      ) : current === 'gear' && view === 'rolls' ? (
        <GearRolls game={game} state={state} mod={mod} setGear={setGear} />
      ) : current === 'gear' ? (
        <GearArtifacts view={view} gearDemo={{ ...state.gearDemo, builds: !!state.builds?.[game.id]?.demo }} tracked={state.gear?.[game.id]?.tracked || []}
          follow={(request, rowId) => setGear(game.id, request, followSource(state, game.id, rowId))} unfollow={id => setGear(game.id, { unfollow: id })}
          link={id => setGear(game.id, { link: id })} reject={id => setGear(game.id, { reject: id })}
          game={game} mod={mod} owned={owned} builds={state.builds?.[game.id]} targets={state.targets?.[game.id]} teams={state.teams?.[game.id]} last={state.gear?.[game.id]?.last || null} scannerOn={!!state.settings?.scanner} setOwner={(id) => setGear(game.id, { owner: id })} pieces={state.gear?.[game.id]?.pieces || []} runs={state.gear?.[game.id]?.runs || []} removePiece={(id) => setGear(game.id, { removePiece: id })} removeRun={(at) => setGear(game.id, { removeRun: at })} />
      ) : current === 'teams' && view === 'check' ? (
        <TeamCheck key={game.id} gameId={game.id} mod={mod} owned={owned} teams={state.teams?.[game.id]} builds={state.builds?.[game.id]} targets={state.targets?.[game.id]}
          needs={state.teamNeeds?.[game.id]} sample={!!state.teamNeedsDemo} setNeed={(slot, charId, value) => setTeamNeed(game.id, slot, charId, value)} />
      ) : current === 'teams' ? (
        <Teams gameId={game.id} builds={state.builds?.[game.id]} plan={state.plan?.[game.id] || []} setPlan={(items) => setPlan(game.id, items)} mod={mod} owned={owned} teams={state.teams?.[game.id]} setTeams={(t) => setTeams(game.id, t)}
          gear={game.gear} loadouts={state.loadouts?.[game.id]} pieces={state.gear?.[game.id]?.pieces || []} setLoadout={(slot, value) => setLoadout(game.id, slot, value)} sample={!!state.sampleTeams?.[game.id]} />
      ) : current === 'versions' && view === 'recap' ? (
        <Recap game={game} state={state} feats={feats} currency={mod?.events?.currency} />
      ) : current === 'versions' ? (
        <Versions game={game} sessions={state.sessions} view={view} mod={mod} ticks={state.updateDay?.[game.id]} setTick={(v, id, done) => setUpdateDay(game.id, v, id, done)} board={state.livestream?.[game.id]} setBoard={(v, b) => setLivestream(game.id, v, b)} />
      ) : current === 'collections' ? (
        <GameCollections game={game} dex={state.dex?.[game.id]} sample={!!state.dexDemo} setDex={setDex} readDex={(id) => window.atlas.readDex(id)} />
      ) : current === 'collection' ? (
        <Collection state={state} setObtained={setObtained} gameId={game.id} />
      ) : current === 'scanner' ? (
        <Scanner game={game} mod={mod} state={state} view={view} owned={owned} />
      ) : current === 'codex' ? (
        <Codex gameId={game.id} mod={mod} owned={owned} region={route.view} />
      ) : current === 'hall-of-fame' ? (
        <HallOfFame state={state} gameId={game.id} />
      ) : current === 'home-journal' ? (
        <HomeJournal game={game} projects={state.homeJournal?.[game.id] || []} sessions={s.list} journal={state.journal} setProjects={(l) => setHomeJournal(game.id, l)} />
      ) : current === 'journal' && view === 'plan' ? (
        <SessionPlan game={game} value={state.sessionPlan?.[game.id]} sessions={s.list} checks={state.checklist?.checks} setPlan={(v) => setSessionPlan(game.id, v)} setCheck={setCheck} />
      ) : current === 'today' ? (
        <GameToday game={game} realm={state.realm} cooldowns={state.cooldowns} checks={state.checklist?.checks} setCooldown={setCooldown} daily={state.dailyRead?.[game.id]} resolve={resolveDaily} demo={!!state.settings?.demo} scannerOn={!!state.settings?.scanner} />
      ) : current === 'journal' ? (
        <Journal game={game} sessions={s.list} journal={state.journal} setJournal={setJournal} away={state.away} setAway={setAway} />
      ) : current === 'pulls' && view === 'spending' ? (
        <Spending game={game} games={state.games} all={state.spending} currency={state.settings?.currency} setValue={(v) => setSpending(game.id, v)} />
      ) : current === 'pulls' && view === 'luck' ? (
        <Luck game={game} value={state.pulls?.[game.id]} />
      ) : current === 'pulls' && view === 'odds' ? (
        <Odds game={game} mod={mod} value={state.pulls?.[game.id]} settings={state.savings?.[game.id]} wish={wish} />
      ) : current === 'pulls' && view === 'pair' ? (
        <PullPlan game={game} mod={mod} value={state.pulls?.[game.id]} settings={state.savings?.[game.id]} wish={wish} demoPulls={(state.pullsDemo || []).includes(game.id)} wishlistDemo={(state.wishlistDemo || []).includes(game.id)} />
      ) : current === 'pulls' && view === 'pity' ? (
        <div className="pulls-cols"><PullsColumn game={game} value={state.pulls?.[game.id]} save={(v, typed) => setPulls(game.id, v, typed)} /></div>
      ) : current === 'pulls' && view === 'reruns' ? (
        <Reruns game={game} mod={mod} banners={state.banners?.[game.id]} last={state.banners?.[game.id + 'Last']} runs={state.banners?.[game.id + 'Runs']} wish={wish} />
      ) : current === 'pulls' ? (
        <Banners game={game} banners={state.banners?.[game.id]} last={state.banners?.[game.id + 'Last']} owned={owned} wish={wish} setWish={setWish} />
      ) : (
        <Overview view={view} game={game} mod={mod} feats={feats} state={state} list={s.list} owned={owned} menu={menu} setCheck={setCheck} />
      )}
        </div>
      </div>
    </div>
  );
}
