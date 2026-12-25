import { mountScreen } from './screen.js';
mountScreen(document.getElementById('screen'), null, null, location.hash.slice(1));
// After an update the page also needs the new version of itself.
addEventListener('suite-reconnected', () => location.reload());
