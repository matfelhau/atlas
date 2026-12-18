import { stats, hours, ago } from '../time.js';
import Characters from './Characters.jsx';
import Stats from './Stats.jsx';
import Banners from './Banners.jsx';
import Plan from './Plan.jsx';
import Teams from './Teams.jsx';
import Versions from './Versions.jsx';
import Journal from './Journal.jsx';
import Savings from './Savings.jsx';
import Prep from './Prep.jsx';
import Character from './Character.jsx';
import { gameModule, features } from '../games/index.js';

const TABS = { overview: 'Overview', characters: 'Characters', teams: 'Teams', plan: 'Plan', banners: 'Banners', savings: 'Savings', prep: 'Patch prep', journal: 'Journal', versions: 'Versions' };

export default function Game({ game, tab, item, sub, state, setOwned, setWishlist, setTeams, setTargets, setPlan, setSavings, setJournal }) {
  const s = stats(state.sessions, game.id);
  const mod = gameModule(game.id);
  const tabs = ['overview', ...features(game).filter((f) => TABS[f])];
  const current = tabs.includes(tab) ? tab : 'overview';
  const owned = state.owned[game.id] || [];
  const setMine = (ids) => setOwned(game.id, ids);
  const wish = state.wishlist?.[game.id] || [];
  const setWish = (ids) => setWishlist(game.id, ids);

  // #/game/<spill>/characters/<id>/<fane>: egen side for én karakter.
  const char = current === 'characters' && item ? mod.find(item) : null;
  if (char) return <Character key={char.id} game={game} c={char} tab={sub} owned={owned} setOwned={setMine} wish={wish} setWish={setWish} builds={state.builds?.[game.id]} history={state.history?.[game.id]} scannerOn={!!state.settings?.scanner} targets={state.targets?.[game.id]} setTargets={(id, t) => setTargets(game.id, id, t)} />;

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

      <div className="tabs">
        {tabs.map((t) => (
          <a key={t} href={`#/game/${game.id}${t === 'overview' ? '' : '/' + t}`} className={t === current ? 'on' : ''}>
            {TABS[t]}
          </a>
        ))}
      </div>

      {current === 'characters' ? (
        <Characters key={item} gameId={game.id} mod={mod} query={item} owned={owned} builds={state.builds?.[game.id]} />
      ) : current === 'plan' ? (
        <Plan gameId={game.id} mod={mod} plan={state.plan?.[game.id] || []} setPlan={(items) => setPlan(game.id, items)} builds={state.builds?.[game.id]} />
      ) : current === 'savings' ? (
        <Savings game={game} mod={mod} value={state.pulls?.[game.id]} settings={state.savings?.[game.id]} setSettings={(v) => setSavings(game.id, v)} wishlist={wish} />
      ) : current === 'prep' ? (
        <Prep game={game} mod={mod} value={state.pulls?.[game.id]} settings={state.savings?.[game.id]} wishlist={wish} plan={state.plan?.[game.id]} />
      ) : current === 'teams' ? (
        <Teams mod={mod} owned={owned} teams={state.teams?.[game.id]} setTeams={(t) => setTeams(game.id, t)} />
      ) : current === 'versions' ? (
        <Versions game={game} sessions={state.sessions} />
      ) : current === 'journal' ? (
        <Journal game={game} sessions={s.list} journal={state.journal} setJournal={setJournal} />
      ) : current === 'banners' ? (
        <Banners game={game} banners={state.banners?.[game.id]} last={state.banners?.[game.id + 'Last']} owned={owned} wish={wish} setWish={setWish} />
      ) : (
        <Stats game={game} mod={tabs.includes('characters') ? mod : null} list={s.list} owned={owned} />
      )}
    </div>
  );
}
