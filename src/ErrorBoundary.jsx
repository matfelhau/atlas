import { Component } from 'react';
import { logError } from './errorlog.js';

// En feil på én side skal ikke gjøre hele vinduet svart: vis en enkel melding og logg feilen.
// App.jsx gir den key={rute}, så neste side prøver på nytt; main.jsx har en ytterste for resten.
export default class ErrorBoundary extends Component {
  state = { failed: null };
  static getDerivedStateFromError() { return { failed: location.hash || '#/' }; }
  componentDidCatch(error) { logError('render', error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="page crashed">
        <h1>Something went wrong on this page</h1>
        <p className="muted">The error was saved in Settings › Data › Error log.</p>
        <div className="crashed-actions">
          <a className="btn" href="#/">Go to Home</a>
          <button className="btn" onClick={() => location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
}
