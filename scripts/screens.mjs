// Take the screenshots in docs/screens from the real app, signed in as a small
// made-up team with the sample company's files. Run it after a change to the page:
//   npm install --no-save --ignore-scripts playwright@1.56.0
//   npm run screens
import { mkdirSync, writeFileSync } from 'node:fs';
import { stage } from './art/stage.mjs';

const out = new URL('../docs/screens/', import.meta.url);
mkdirSync(out, { recursive:true });
const { browser, open, signIn, go, close, openTask, hire, shareOut, stop } = await stage();
const studio = await browser.newPage();

// Draw a picture around the captured page and save it as WebP.
async function save(name, draw, input, quality = .9) {
  const url = await studio.evaluate(async ([draw, input, quality]) => {
    const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
    const images = await Promise.all(input.images.map(load));
    const canvas = document.createElement('canvas');
    await new Function('canvas', 'images', 'input', 'return (' + draw + ')(canvas, images, input)')(canvas, images, input);
    return canvas.toDataURL('image/webp', quality);
  }, [String(draw), input, quality]);
  writeFileSync(new URL(name + '.webp', out), Buffer.from(url.split(',')[1], 'base64'));
}
const data = buffer => 'data:image/png;base64,' + buffer.toString('base64');

// A plain browser window with rounded corners on a transparent background.
function browserWindow(canvas, [shot], { scale, title, marks = [] }) {
  const s = scale, bar = 40 * s, w = shot.width, h = shot.height + bar, r = 14 * s, g = canvas.getContext('2d');
  canvas.width = w; canvas.height = h;
  g.beginPath(); g.roundRect(0, 0, w, h, r); g.clip();
  g.fillStyle = '#e4ebe7'; g.fillRect(0, 0, w, bar);
  for (const [i, color] of ['#d98a7d', '#dfb874', '#7dbb9f'].entries()) { g.beginPath(); g.arc((22 + i * 19) * s, bar / 2, 5.5 * s, 0, 7); g.fillStyle = color; g.fill(); }
  g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(w / 2 - 190 * s, 8 * s, 380 * s, 24 * s, 12 * s); g.fill();
  g.fillStyle = '#5b716c'; g.font = `500 ${12.5 * s}px Inter, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(title, w / 2, bar / 2 + s * .5);
  g.drawImage(shot, 0, bar);
  for (const [i, [x, y]] of marks.entries()) {
    const cx = x * s, cy = y * s + bar;
    g.beginPath(); g.arc(cx, cy, 16 * s, 0, 7); g.fillStyle = '#103b34'; g.fill();
    g.lineWidth = 3 * s; g.strokeStyle = '#cdf58b'; g.stroke();
    g.fillStyle = '#ffffff'; g.font = `700 ${15 * s}px Inter, sans-serif`; g.fillText(String(i + 1), cx, cy + s * .7);
  }
  g.beginPath(); g.roundRect(s / 2, s / 2, w - s, h - s, r); g.lineWidth = s; g.strokeStyle = 'rgba(16,59,52,.22)'; g.stroke();
}
function phones(canvas, shots, { scale }) {
  const s = scale, pad = 11 * s, gap = 34 * s, w = shots[0].width + pad * 2, h = shots[0].height + pad * 2, g = canvas.getContext('2d');
  canvas.width = shots.length * w + (shots.length - 1) * gap; canvas.height = h;
  for (const [i, shot] of shots.entries()) {
    const x = i * (w + gap);
    g.fillStyle = '#0f2b26'; g.beginPath(); g.roundRect(x, 0, w, h, 50 * s); g.fill();
    g.lineWidth = 1.5 * s; g.strokeStyle = '#4d7468'; g.beginPath(); g.roundRect(x + s, s, w - 2 * s, h - 2 * s, 49 * s); g.stroke();
    g.save(); g.beginPath(); g.roundRect(x + pad, pad, shot.width, shot.height, 39 * s); g.clip();
    g.drawImage(shot, x + pad, pad); g.restore();
  }
}
// One window of the app, with a little of the page behind it.
function cutout(canvas, [shot], { scale }) {
  const s = scale, w = shot.width, h = shot.height, g = canvas.getContext('2d');
  canvas.width = w; canvas.height = h;
  g.beginPath(); g.roundRect(0, 0, w, h, 14 * s); g.clip(); g.drawImage(shot, 0, 0);
}
async function desktop(page, name, { marks = [], point, title = '127.0.0.1:4370' } = {}) {
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.activeElement?.blur());
  if (point) { await page.locator(point).hover(); await page.locator('#tip').waitFor(); }
  const at = [];
  for (const [selector, dx, dy, side] of marks) {
    const box = await page.locator(selector).first().boundingBox();
    at.push([(side === 'right' ? box.x + box.width : box.x) + dx, box.y + dy]);
  }
  await save(name, browserWindow, { images:[data(await page.screenshot())], scale:2, title, marks:at });
}

try {
  const size = { width:1280, height:800 };
  const dana = await open(size);
  await desktop(dana, 'first-account');
  await signIn(dana, 'dana', '#setup');

  await hire(dana);
  await desktop(dana, 'team');

  await shareOut(dana);
  const sam = await open(size);
  await desktop(sam, 'sign-in', { title:'work.example.internal' });
  await signIn(sam, 'sam');
  await sam.locator('.task', { hasText:'Chase late delivery' }).locator('[data-take]').click();
  await sam.locator('#notice', { hasText:'This task is yours' }).waitFor();
  await openTask(sam, 'Chase late delivery', 'PO-4002');
  await sam.locator('#note textarea').fill('Flint Hills says the last 12 wheels leave Monday.');
  await sam.getByRole('button', { name:'Add note' }).click();
  await sam.locator('#history', { hasText:'leave Monday' }).waitFor();
  await sam.locator('#note textarea').fill('Waiting for a tracking number from Flint Hills.');
  await sam.getByRole('button', { name:'Mark blocked' }).click();
  await sam.locator('#history', { hasText:'Marked blocked' }).waitFor();
  await sam.locator('#notice').waitFor({ state:'hidden' }).catch(() => {});
  await desktop(sam, 'task');
  await close(sam);
  await go(sam, 'mine');
  await sam.locator('#notice').evaluate(el => { el.hidden = true; });
  await desktop(sam, 'my-work');
  // The numbers match the list under this picture in the help page and the tour.
  await desktop(sam, 'my-work-guide', { marks:[['.kpis', 0, 0], ['.heading .row', 0, 0], ['.panel >> nth=0', 0, 24],
    ['.task .meta', -22, 14], ['.panel >> nth=1', 0, 24], ['[data-take]', 26, -6, 'right']] });

  // The assistant's window with text from the page. Nobody asks it here, so no answer is made up.
  await sam.locator('.task', { hasText:'PO-4002' }).getByText('still to come from').evaluate(el => getSelection().selectAllChildren(el));
  await sam.locator('suite-qwen .launch').click();
  await sam.locator('suite-qwen #question').fill('Draft a short, friendly message that asks the vendor for a tracking number.');
  await sam.evaluate(() => document.querySelector('suite-qwen').shadowRoot.activeElement?.blur());
  const helper = await sam.locator('suite-qwen dialog').boundingBox(), edge = 34;
  await save('ask-qwen', cutout, { images:[data(await sam.screenshot({ clip:{ x:helper.x - edge, y:helper.y - edge, width:helper.width + edge * 2, height:helper.height + edge * 2 } }))], scale:2 });

  await dana.reload();
  await dana.locator('.kpis').waitFor();
  await go(dana, 'all');
  await desktop(dana, 'all-work');
  await dana.locator('[data-view=calendar]').click();
  await dana.setViewportSize({ ...size, height:890 }); // Room for every duty.
  await desktop(dana, 'calendar', { point:'.square[aria-label*="DS-2002"]' });
  await dana.setViewportSize(size);
  await dana.locator('[data-rows=person]').click();
  await desktop(dana, 'calendar-person');
  await dana.locator('[data-view=list]').click();
  await go(dana, 'orders');
  await desktop(dana, 'orders');
  await dana.locator('[data-sale="DS-2002"]').click();
  await dana.getByText('Linked records').waitFor();
  await desktop(dana, 'order');
  await close(dana);
  await go(dana, 'connections');
  await desktop(dana, 'connections');

  const phone = await open({ width:390, height:800 });
  await signIn(phone, 'sam');
  const shots = [await phone.screenshot()];
  await openTask(phone, 'Chase late delivery', 'PO-4002');
  await phone.evaluate(() => document.activeElement?.blur());
  shots.push(await phone.screenshot());
  await close(phone);
  await go(phone, 'orders');
  shots.push(await phone.screenshot());
  await save('phones', phones, { images:shots.map(data), scale:2 });
  console.log('Saved the screenshots in docs/screens.');
} finally { await stop(); }
