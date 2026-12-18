import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import { logError } from './errorlog.js';
import './styles.css';

addEventListener('error', (e) => logError('renderer', e.error || e.message));
addEventListener('unhandledrejection', (e) => logError('promise', e.reason));

createRoot(document.getElementById('root')).render(<ErrorBoundary><App /></ErrorBoundary>);
