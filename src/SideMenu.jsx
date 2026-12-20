import MenuIcon from './MenuIcon.jsx';

export default function SideMenu({ menu, current, label }) {
  return (
    <nav className="ws-menu" aria-label={label}>
      {menu.map((sec) => (
        <div key={sec.key} className="ws-sec">
          <div className="ws-label">{sec.label}</div>
          {sec.items.map((it) => (
            <a key={it.key} href={it.href} className={it.key === current && !it.external ? 'on' : ''} aria-current={it.key === current && !it.external ? 'page' : undefined}>
              <MenuIcon name={it.icon} />{it.label}{it.count ? <span className="ws-count">{it.count}</span> : null}
            </a>
          ))}
        </div>
      ))}
    </nav>
  );
}
