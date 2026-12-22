import { render } from 'preact';
import './ui/styles.css';
import './ui/ticket.css';
import './ui/ticket-ui.css';
import './ui/stalls.css';
import './ui/sheets.css';
import './ui/motion.css';
import './ui/rushTable.css';
import './ui/daysheet.css';
import './ui/takings.css';
import './ui/reactions.css';
import './ui/portrait/base.css';
import { App } from './ui/App';
import { installTelemetry } from './net/telemetry';
import { startAccountSync } from './ui/account';

installTelemetry();
// PLAN-131: iPhone Safari shows a button's pressed look (:active) only on a page that listens for touches.
document.addEventListener('touchstart', () => undefined, { passive: true });
startAccountSync();

render(<App />, document.getElementById('app')!);
