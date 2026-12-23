// Rebuild every picture in docs/assets, and the two-page brief, from the sample
// business in src/demo.mjs.
//   npm ci --ignore-scripts && npm run guide -- [name ...]
// Needs a Chromium that Playwright can start, and ffmpeg for small files.
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serverFor } from '../../server.mjs';
import { demoSnapshot } from '../../src/demo.mjs';
import { buildReport } from '../../src/report.mjs';
import { banner, brief } from './brief.mjs';
import { dataCards } from './cards.mjs';
import { explainers } from './explainers.mjs';
import { hero, narrow, social, walkthrough, frame } from './scenes.mjs';
import { screens } from './screens.mjs';

const out = fileURLToPath(new URL('../../docs/assets/', import.meta.url));
const pdf = fileURLToPath(new URL('../../docs/Operations-brief.pdf', import.meta.url));
const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
const wanted = process.argv.slice(2);
const want = name => !wanted.length || wanted.includes(name);
const work = mkdtempSync(join(tmpdir(), 'operations-graphics-'));
mkdirSync(out, { recursive: true });

const report = buildReport(demoSnapshot(), { demo: true });
const server = serverFor(() => report).listen(0, '127.0.0.1');
await once(server, 'listening');
const site = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ channel: process.env.GRAPHICS_BROWSER });
const total = [];

// 256 colors are plenty for flat interface art and cut each file by two thirds.
function save(name, png, dither = 'none') {
  const raw = join(work, name + '.png'), file = join(out, name + '.png');
  writeFileSync(raw, png);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-vf', 'split[a][b];[a]palettegen=reserve_transparent=1:transparency_color=white:stats_mode=single[p];' +
    `[b][p]paletteuse=dither=${dither}:alpha_threshold=128`, '-compression_level', '9', '-pred', 'none', '-frames:v', '1', '-update', '1', file]);
  total.push([name, statSync(file).size]);
}
async function show(html, { width, height = 1200, theme = 'light', scale = 2, style = '', title = '' }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.setContent(`<!doctype html><html lang="en" data-theme="${theme}"><title>${title}</title><style>${css}${style}</style><body>${html}</body></html>`);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]));
  return page;
}
async function draw(html, options) {
  const page = await show(html, options);
  const png = await page.locator('body > :first-child').screenshot({ omitBackground: true });
  await page.close();
  return png;
}
async function start({ size: [width, height], scale = 2, path = '/', ready = '.finding' }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: 'reduce', bypassCSP: true });
  await page.goto(site + path);
  await page.locator(ready).first().waitFor();
  // The font used here widens hyphens when figures are tabular. Windows fonts do not.
  await page.addStyleTag({ content: 'body{font-variant-numeric:normal!important;caret-color:transparent}' });
  return page;
}
async function capture(screen) {
  const page = await start(screen);
  await screen.open(page);
  await page.waitForTimeout(150);
  const png = await page.screenshot();
  await page.close();
  return png;
}

try {
  for (const { name, html } of [...dataCards(report), ...explainers()]) {
    if (!want(name)) continue;
    for (const theme of ['light', 'dark']) save(`${name}-${theme}`, await draw(`<section class="card">${html}</section>`, { width: 1000, theme }));
  }
  for (const screen of screens) if (want(screen.name)) save(screen.name,
    await draw(frame(await capture(screen), screen.size[0], '127.0.0.1:4350' + (screen.path ?? '')), { width: screen.size[0] + 2 }));
  for (const scene of [hero, social, narrow]) if (want(scene.name)) save(scene.name, await draw(...await scene.build(capture)), scene.dither);
  if (want(banner.name)) save(banner.name, await draw(...banner.build(report)));
  if (want('brief')) {
    const overview = await capture({ size: [1120, 700], open: async () => {} });
    const page = await show(brief(report, overview), { width: 816, title: 'Operations: a two-page brief', style: '@page{size:816px 1056px;margin:0}' });
    // Nothing may run into the line at the foot of a page.
    for (const [i, room] of (await page.locator('.sheet').evaluateAll(sheets => sheets.map(s =>
      s.querySelector('footer').getBoundingClientRect().top - s.querySelector('.text').getBoundingClientRect().bottom))).entries()) if (room < 8) throw Error(`Page ${i + 1} of the brief is ${Math.round(8 - room)} px too long.`);
    const pages = [];
    for (const sheet of await page.locator('.sheet').all()) pages.push(await sheet.screenshot());
    await page.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true, tagged: true });
    await page.close();
    total.push(['Operations-brief.pdf', statSync(pdf).size]);
    save('brief', await draw(`<div class="pair">${pages.map(png => `<div class="sheet"><img src="data:image/png;base64,${png.toString('base64')}"></div>`).join('')}</div>`, { width: 1000 }));
  }
  if (want(walkthrough.name)) total.push([walkthrough.name, await walkthrough.build({ page: start, draw, work, file: join(out, walkthrough.name + '.gif') })]);
  for (const [name, bytes] of total) console.log(String(Math.round(bytes / 1024)).padStart(5) + ' KB  ' + name);
  console.log(String(Math.round(total.reduce((n, [, b]) => n + b, 0) / 1024)).padStart(5) + ' KB  in ' + total.length + ' files');
} finally {
  await browser.close();
  server.close();
  rmSync(work, { recursive: true, force: true });
}
