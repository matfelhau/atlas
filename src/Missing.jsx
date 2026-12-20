import { DASH, DASH_LABEL, reasonLine, seenText } from './missing.js';

// Shared pieces for pages without data (docs/specs/224.md). The dash is the Unknown mark and is read as "Unknown".
export function Dash({ label = DASH_LABEL }) {
  return <span className="muted" role="img" aria-label={label}>{DASH}</span>;
}

// The .big of a stat: the number, or a muted dash. A last known number gets "Last seen" from the caller under the label.
export function StatValue({ state, children }) {
  const shown = state.kind === 'value' || state.kind === 'seen';
  return shown ? <div className="big">{children ?? state.text}</div> : <div className="big muted"><Dash /></div>;
}

export function SeenLine({ state, now }) {
  return state.kind === 'seen' ? <div className="muted small">{seenText(state.at, now)}</div> : null;
}

// One .kv-row: label left, the value or the dash and its reason right, at most one .btn.small (only for "add").
// href makes the button a link to the page where the number is typed; no href and no onAdd means no button.
export function MissingRow({ label, state, action = 'Add count', onAdd, href, now, children }) {
  const button = state.action && (href ? <a className="btn small" href={href}>{action}</a> : onAdd ? <button type="button" className="btn small" onClick={onAdd}>{action}</button> : null);
  return (
    <div className="kv-row">
      <span>{label}</span>
      {state.kind === 'value' ? <b>{children ?? state.text}</b>
        : state.kind === 'seen' ? <span><span className="muted">{seenText(state.at, now)}</span> <b>{children ?? state.text}</b></span>
          : <span>{state.kind === 'add' ? <Dash /> : <span className="muted">{state.note}</span>}{button && <> {button}</>}</span>}
    </div>
  );
}

export function PanelNote({ text }) {
  return <p className="muted">{text}</p>;
}

export function ReasonLine({ states }) {
  const text = reasonLine(states);
  return text ? <p className="muted">{text}</p> : null;
}
