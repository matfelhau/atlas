// Designreferansen (#/design): alle felles byggeklosser på én side, slik docs/DESIGN.md beskriver dem.
// Skjermbildetestene tar bilde av den, så en endring i en felles stil synes her først.
import { useState } from 'react';
import SideMenu from '../SideMenu.jsx';
import MenuIcon from '../MenuIcon.jsx';
import { ICONS } from '../menuIcons.js';
import { insightsMenu } from '../nav.js';
import { Toggle, Row } from '../settingsParts.jsx';
import { FONT_SIZES, RADII } from '../design.js';

const COLOURS = [
  ['--bg', 'App background'], ['--surface', 'Widgets, cards'], ['--raised', 'Inputs, chips, buttons'], ['--hover', 'Button hover'],
  ['--line', 'Borders'], ['--line-strong', 'Button border'], ['--text', 'Primary text'], ['--muted', 'Secondary text'],
  ['--dim', 'Ticks, disabled'], ['--gold', 'Brand, primary action'], ['--select', 'Selected, focus'], ['--head', 'Widget titles'],
  ['--pos', 'Increase, success'], ['--neg', 'Decrease, warning'], ['--danger', 'Destructive'],
];

export default function DesignReference() {
  const [seg, setSeg] = useState('30d');
  const [on, setOn] = useState(true);
  const [pressed, setPressed] = useState(true);
  return (
    <div className="page design-ref">
      <div className="page-head"><h1>Design reference</h1><span className="muted">Every shared component. Rules in docs/DESIGN.md.</span></div>

      <section className="widget">
        <div className="w-head">Buttons <span className="w-note">The same button everywhere</span></div>
        <div className="dr-row">
          <button className="btn">Default</button>
          <button className="btn primary">Primary</button>
          <button className="btn danger">Delete</button>
          <button className="btn" aria-pressed={pressed} onClick={() => setPressed(!pressed)}>Pressed</button>
          <button className="btn" disabled>Disabled</button>
          <button className="btn small">Small</button>
          <button className="btn ghost small">Ghost</button>
          <button className="icon-btn" aria-label="Back">‹</button>
          <button className="icon-btn" aria-label="Close">×</button>
          <span><button className="text-btn">Text button</button></span>
          <button className="tile-btn" style={{ width: 160 }}><img src="./genshin/banner.webp" alt="" /><span>Picture</span></button>
        </div>
        <div className="dr-gold"><span>On gold</span><button className="btn dark">Restart</button><button className="icon-btn on-gold" aria-label="Hide">×</button></div>
        <button className="btn block more">Show more</button>
      </section>

      <div className="dr-grid">
        <section className="widget">
          <div className="w-head">Controls</div>
          <div className="seg small" role="group" aria-label="Period">
            {['7d', '30d', '90d', 'all'].map((k) => <button key={k} className={seg === k ? 'on' : ''} aria-pressed={seg === k} onClick={() => setSeg(k)}>{k === 'all' ? 'All' : k.toUpperCase()}</button>)}
          </div>
          <Row title="Toggle" text="On or off.">
            <Toggle label="Example" on={on} onChange={setOn} />
          </Row>
          <div className="dr-row">
            <input className="search" placeholder="Search" aria-label="Search example" />
            <select className="btn" aria-label="Select example"><option>Select</option></select>
          </div>
        </section>

        <section className="widget">
          <div className="w-head">Numbers and chips <span className="w-note">Hover readout goes here</span></div>
          <div className="dr-row">
            <div><div className="big">12h 40m</div><div className="label">This week</div></div>
            <div><div className="big">7</div><div className="label">Streak</div></div>
          </div>
          <div className="kv-row"><span>Row label</span><span className="chip">Value</span></div>
          <button className="row-btn" aria-pressed="true"><span>Selected row</span><span className="muted">2 of 5</span></button>
          <button className="row-btn"><span>Row button</span><span className="muted">Not started</span></button>
          <div className="kv-row faded"><span>Faded row</span><span className="muted">On break</span></div>
          <div className="dr-row">
            <span className="chip">3 days</span><span className="chip up">▲ 2h</span><span className="chip down">▼ 1h</span><span className="chip strong">5★</span><button className="chip">Pick me</button><button className="chip on" aria-pressed="true">Picked</button>
          </div>
        </section>

        <section className="widget">
          <div className="w-head">Empty state</div>
          <div className="empty"><span>No sessions yet.</span><span className="muted">Play a tracked game and it shows up here.</span></div>
        </section>
      </div>

      <div className="tabs" role="tablist"><a className="on" href="#/design">Tabs</a><a href="#/design">Second</a><a href="#/design">Third</a></div>

      <section className="widget">
        <div className="w-head">Colours <span className="w-note">Tokens in src/styles.css</span></div>
        <div className="dr-swatches">
          {COLOURS.map(([v, use]) => (
            <div key={v} className="dr-swatch"><i style={{ background: `var(${v})` }} /><b>{v}</b><span className="muted">{use}</span></div>
          ))}
        </div>
      </section>

      <section className="widget">
        <div className="w-head">Menu icons<span className="w-note">src/menuIcons.js</span></div>
        <div className="dr-row">
          {Object.keys(ICONS).map((n) => <div key={n}><MenuIcon name={n} /> <span className="muted">{n}</span></div>)}
        </div>
      </section>

      <div className="dr-grid">
        <section className="widget">
          <div className="w-head">Side menu<span className="w-note">Games and Insights</span></div>
          <SideMenu menu={insightsMenu()} current="report" label="Example Insights sections" />
        </section>
        <section className="widget">
          <div className="w-head">Type scale</div>
          {FONT_SIZES.slice().reverse().map((n) => <div key={n} className="dr-type" style={{ fontSize: n }}>{n}px Atlas</div>)}
        </section>
        <section className="widget">
          <div className="w-head">Radius scale</div>
          <div className="dr-row">{RADII.filter((n) => n >= 2).map((n) => <div key={n} className="dr-radius" style={{ borderRadius: n }}>{n}</div>)}</div>
        </section>
      </div>
    </div>
  );
}
