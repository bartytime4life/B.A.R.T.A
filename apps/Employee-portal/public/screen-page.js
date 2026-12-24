import { mountScreen } from './screen.js';
mountScreen(document.getElementById('screen'), null, null, location.hash.slice(1));
