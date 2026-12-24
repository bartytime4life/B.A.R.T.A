// Draw every picture in docs/art. Run it after a change to the sample data, the
// task rules or the drawings themselves:
//   npm install --no-save --ignore-scripts opentype.js@2.0.2 @fontsource/inter@5.3.2 playwright@1.56.0
//   npm run art
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { banner, facts, preview } from './art/banner.mjs';
import * as charts from './art/charts.mjs';
import * as diagrams from './art/diagrams.mjs';
import { themes } from './art/kit.mjs';

const out = new URL('../docs/art/', import.meta.url);
mkdirSync(out, { recursive:true });
const save = (name, sheet) => writeFileSync(new URL(name, out), String(sheet));

save('banner.svg', banner());
const { journey, suite, life, folders, network } = diagrams, { morning, bill, trace } = charts;
for (const [name, draw] of Object.entries({ facts, journey, suite, life, folders, network, morning, bill, trace })) {
  for (const theme of Object.values(themes)) save(`${name}-${theme.name}.svg`, draw(theme));
}

// GitHub's link preview has to be a bitmap. It is set by hand under
// Settings > General > Social preview.
const { chromium } = await import('playwright');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport:{ width:1280, height:640 } });
  await page.setContent(`<body style="margin:0">${preview()}`);
  await page.screenshot({ path:fileURLToPath(new URL('social-preview.jpg', out)), type:'jpeg', quality:92 });
} finally { await browser.close(); }
console.log('Drew the pictures in docs/art.');
