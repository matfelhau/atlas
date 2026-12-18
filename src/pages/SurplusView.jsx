import { surplusText } from '../surplus.js';

const chips = { needed: 'chip strong', optional: 'chip', rescan: 'chip down' };

export function SurplusView({ rows = [], unknown }) {
  return (
    <section className="widget">
      <div className="w-head">Surplus<span className="w-note">After every step in your upgrade plan</span></div>
      {unknown || !rows.length ? (
        <div className="empty">
          <span>{unknown ? 'Surplus unknown' : 'No surplus'}</span>
          <span className="muted">{unknown ? 'A step in your upgrade plan has unknown costs.' : 'Nothing in your bag is above what your plan needs.'}</span>
        </div>
      ) : (
        <>
          <div className="roster-wrap flat">
            <table className="roster">
              <thead><tr><th>Material</th><th className="num">Left over</th><th>Suggestion</th><th>Status</th></tr></thead>
              <tbody>
                {rows.map(row => {
                  const text = surplusText(row);
                  return (
                    <tr key={row.id}>
                      <td>{row.name}</td>
                      <td className="num">{text.have}</td>
                      <td>{text.action}
                        {row.state !== 'rescan' && <div className="muted">{row.ratio} {row.name} make 1 {row.toName}</div>}
                      </td>
                      <td><span className={chips[row.state]}>{text.chip}</span>
                        {row.state === 'needed' && <div className="muted">Plan is short {row.toShort}</div>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="muted">Atlas never crafts for you. Read the material again after crafting.</p>
        </>
      )}
    </section>
  );
}
