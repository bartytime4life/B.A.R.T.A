// Pictures made from several captures: the banner, the social card, the narrow
// layout and the animated walkthrough.
import { execFileSync } from 'node:child_process';
import { statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { icon, mark } from './cards.mjs';

const image = (png, width) => `<img width="${width}" src="data:image/png;base64,${png.toString('base64')}">`;
export const frame = (png, width, address = '127.0.0.1:4350') => `<div class="window" style="width:${width + 2}px">
  <div class="chrome"><i></i><i></i><i></i><span>${address}</span><b>Sample data</b></div>${image(png, width)}</div>`;

const open = text => async page => {
  await page.locator('#list .row').filter({ hasText: text }).first().click();
};
const cube = `<svg class="cube" viewBox="0 0 36 36" aria-hidden="true"><path d="M18 1 34 9.500 18 18 2 9.500ZM2 13l14.500 7.800V35L2 27.400ZM34 13l-14.500 7.800V35L34 27.400Z"/></svg>`;

// The overview, with the finding panel lifted out in front of it.
async function banner(capture, height) {
  const overview = await capture({ size: [1120, 900], open: async () => {} });
  const panel = await capture({ size: [560, 398], open: open('Bill needs a three-way review') });
  return [`<section class="hero" style="height:${height}px">${cube}
    <div class="pitch"><div class="logo">${mark(40)}Operations</div>
      <h1>See where your orders, deliveries and bills disagree.</h1>
      <p>One screen compares what you planned, ordered, received and were billed for. It reads your records and never changes them.</p>
      <ul>${['Runs on your own PC', 'Read only', 'No account'].map(text => `<li>${icon('check', 17)}${text}</li>`).join('')}</ul></div>
    <div class="stand">${frame(overview, 860)}</div><div class="lift">${image(panel, 430)}</div></section>`, { width: 1280, height }];
}
export const hero = { name: 'hero', build: capture => banner(capture, 620) };
export const social = { name: 'social-preview', build: async capture => {
  const [html, options] = await banner(capture, 640);
  // Sites that show the card round its corners themselves.
  return [html, { ...options, scale: 1, style: '.hero{border-radius:0}' }];
} };

// The same app in a window beside another program.
export const narrow = { name: 'screen-narrow', build: async capture => {
  const shots = [];
  for (const act of [async () => {}, open('Bill needs a three-way review'), page => page.getByRole('link', { name: 'Outbound', exact: true }).click()])
    shots.push(await capture({ size: [390, 800], open: act }));
  return [`<div class="trio">${shots.map(png => frame(png, 390, 'Operations')).join('')}</div>`, { width: 1232 }];
} };

// Seven short scenes with a pointer. Unchanged pixels cost almost nothing in a GIF.
export const walkthrough = { name: 'walkthrough', async build({ page: start, draw, work, file }) {
  const [width, height] = [960, 720];
  const page = await start({ size: [width, height], scale: 1.5 });
  const frames = [];
  let shot, caption, at = { x: 560, y: 600 };
  const snap = async text => { await page.waitForTimeout(160); shot = await page.screenshot(); caption = text; };
  async function add(seconds, pressed = false) {
    const html = `<div class="film" style="width:${width}px">${image(shot, width)}
      <svg class="pointer${pressed ? ' pressed' : ''}" style="left:${at.x - 22}px;top:${at.y - 22}px" width="60" height="60"><circle cx="22" cy="22" r="17"/><path d="M22 22v22l6-5 4 9 5-2-4-9 8-1z"/></svg>
      <p>${caption}<i>Sample data</i></p></div>`;
    const name = join(work, `film-${String(frames.length).padStart(3, '0')}.png`);
    writeFileSync(name, await draw(html, { width, scale: 1.5 }));
    frames.push([name, seconds]);
  }
  async function press(target) {
    const box = await target.boundingBox(), from = at;
    const to = { x: Math.round(box.x + Math.min(box.width * .5, 210)), y: Math.round(box.y + box.height / 2) };
    for (let i = 1; i <= 7; i++) {
      const t = i / 7, ease = t * t * (3 - 2 * t);
      at = { x: Math.round(from.x + (to.x - from.x) * ease), y: Math.round(from.y + (to.y - from.y) * ease) };
      await add(i < 7 ? .06 : .35);
    }
    await add(.18, true);
    await target.click();
  }
  const panel = page.getByRole('dialog'), tab = name => page.getByRole('link', { name, exact: true });
  await snap('Start with what needs attention. The most urgent items come first.');
  await add(2.8);
  await press(page.locator('#list .row').filter({ hasText: 'Bill needs a three-way review' }));
  await snap('This bill asks for 42 wheels at $98. You ordered at $87 and received 36.');
  await add(3.6);
  await press(panel.locator('.lineCard').first());
  await snap('One click follows that order through every app.');
  await add(1.4);
  await panel.evaluate(node => { node.scrollTop = 330; });
  await snap('One click follows that order through every app.');
  await add(2.6);
  await press(panel.getByRole('button', { name: 'Close panel' }));
  await snap('Fix it in the app that owns the record. Operations only reads.');
  await add(1.6);
  await press(tab('Outbound'));
  await snap('See what is left to ship, with every departure counted once.');
  await add(3);
  await press(tab('Checks & feeds'));
  await snap('Know what was checked, and what could not be.');
  await add(3);
  const end = join(work, 'film-end.png');
  writeFileSync(end, await draw(`<div class="film end" style="width:${width}px;height:${height + 56}px">${mark(76)}<h1>Operations</h1><span>Try it with sample data. No setup, no account.</span></div>`, { width, scale: 1.5 }));
  frames.push([end, 2.6]);
  await page.close();
  const list = join(work, 'film.txt');
  writeFileSync(list, frames.map(([name, seconds]) => `file '${name}'\nduration ${seconds}\n`).join('') + `file '${end}'\n`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-fps_mode', 'vfr', '-vf',
    'split[a][b];[a]palettegen=max_colors=200:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', '-loop', '0', file]);
  return statSync(file).size;
} };
