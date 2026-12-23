// Record docs/screens/walkthrough.webp, a short silent film of the real app. The
// clicks are real, and so are the records that arrive at noon. Run it after a
// change to the page:
//   npm install --no-save --ignore-scripts playwright@1.56.0
//   npm run walkthrough
import { hash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stage } from './art/stage.mjs';

const { root, browser, open, signIn, go, at, hire, shareOut, stop } = await stage();
const size = { width:1040, height:648 }, scale = 1.25, bar = 40, foot = 72;
const studio = await browser.newPage();

// Everything below runs in the studio page. It draws one frame, compares it with
// the one before and returns only the part that changed.
await studio.evaluate(({ size, scale, bar, foot }) => {
  const s = scale, w = size.width * s, h = (size.height + bar + foot) * s, shots = [];
  const make = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently:true }); };
  let now = make(), before = make(), first = true;
  const text = (words, x, y, font, color) => { now.font = font; now.fillStyle = color; now.fillText(words, x * s, y * s); return now.measureText(words).width / s; };
  const round = (x, y, w, h, r, color) => { now.beginPath(); now.roundRect(x * s, y * s, w * s, h * s, r * s); now.fillStyle = color; now.fill(); };

  window.addShot = async url => { const i = new Image(); i.src = url; await i.decode(); return shots.push(i) - 1; };
  window.draw = ({ shot, cursor, ring, time, line, step, steps }) => {
    now.clearRect(0, 0, w, h);
    now.save(); now.beginPath(); now.roundRect(0, 0, w, h, 14 * s); now.clip();
    now.textBaseline = 'middle'; now.textAlign = 'left';
    round(0, 0, size.width, bar, 0, '#e4ebe7');
    for (const [i, color] of ['#d98a7d', '#dfb874', '#7dbb9f'].entries()) { now.beginPath(); now.arc((22 + i * 19) * s, bar / 2 * s, 5.5 * s, 0, 7); now.fillStyle = color; now.fill(); }
    round(size.width / 2 - 150, 8, 300, 24, 12, '#ffffff');
    now.textAlign = 'center'; text('work.example.internal', size.width / 2, bar / 2 + .5, `500 ${12.5 * s}px Inter, sans-serif`, '#5b716c');
    now.textAlign = 'right'; text('Sample company', size.width - 18, bar / 2 + .5, `500 ${12.5 * s}px Inter, sans-serif`, '#5b716c');
    now.drawImage(shots[shot], 0, bar * s);
    const top = bar + size.height, middle = top + foot / 2;
    round(0, top, size.width, foot, 0, '#103b34');
    now.textAlign = 'left'; now.font = `700 ${17 * s}px Inter, sans-serif`;
    const chip = now.measureText(time).width / s + 22;
    round(24, middle - 16, chip, 32, 9, '#cdf58b');
    text(time, 35, middle + 1, now.font, '#103b34');
    text(line, 24 + chip + 16, middle + 1, `600 ${18.5 * s}px Inter, sans-serif`, '#ffffff');
    for (let i = 0; i < steps; i++) round(size.width - 26 - (steps - i) * 14, middle - 3.5, 7, 7, 4, i === step ? '#cdf58b' : '#3f6a60');
    if (ring) { now.beginPath(); now.arc(cursor[0] * s, (cursor[1] + bar) * s, (8 + ring * 18) * s, 0, 7); now.lineWidth = 3 * s; now.strokeStyle = `rgba(20,104,87,${1 - ring})`; now.stroke(); }
    if (cursor) {
      now.save(); now.translate(cursor[0] * s, (cursor[1] + bar) * s); now.scale(1.45 * s, 1.45 * s);
      now.beginPath(); for (const [i, p] of [[0, 0], [0, 16.6], [3.9, 12.9], [6.6, 19.1], [9.2, 18], [6.5, 11.9], [11.9, 11.9]].entries()) now[i ? 'lineTo' : 'moveTo'](...p); now.closePath();
      now.lineJoin = 'round'; now.lineWidth = 2.4; now.strokeStyle = '#ffffff'; now.stroke(); now.fillStyle = '#10201c'; now.fill(); now.restore();
    }
    now.restore();

    const a = new Uint32Array(now.getImageData(0, 0, w, h).data.buffer), b = new Uint32Array(before.getImageData(0, 0, w, h).data.buffer);
    let left = w, right = -1, up = h, down = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[y * w + x] !== b[y * w + x]) {
      if (x < left) left = x; if (x > right) right = x; if (y < up) up = y; down = y;
    }
    [now, before] = [before, now];
    if (first) { first = false; [left, up, right, down] = [0, 0, w - 1, h - 1]; }
    if (right < 0) return null;
    left &= ~1; up &= ~1; // A frame starts at even numbers.
    const part = document.createElement('canvas');
    part.width = right - left + 1; part.height = down - up + 1;
    part.getContext('2d').drawImage(before.canvas, -left, -up);
    return { x:left, y:up, w:part.width, h:part.height, data:part.toDataURL('image/webp', .86).split(',')[1] };
  };
}, { size, scale, bar, foot });

// Put the parts together as one animated WebP.
const frames = [];
function film() {
  const u24 = n => Buffer.from([n & 255, n >> 8 & 255, n >> 16 & 255]);
  const chunk = (name, body) => { const head = Buffer.alloc(8); head.write(name); head.writeUInt32LE(body.length, 4); return Buffer.concat([head, body, Buffer.alloc(body.length & 1)]); };
  const picture = file => { // Only the pixels of a still picture, without its own header.
    const parts = [];
    for (let i = 12; i < file.length;) {
      const length = file.readUInt32LE(i + 4), end = i + 8 + length + (length & 1);
      if (['ALPH', 'VP8 ', 'VP8L'].includes(file.toString('latin1', i, i + 4))) parts.push(file.subarray(i, end));
      i = end;
    }
    return Buffer.concat(parts);
  };
  const [{ w, h }] = frames;
  const body = Buffer.concat([Buffer.from('WEBP'),
    chunk('VP8X', Buffer.concat([Buffer.from([0b10010, 0, 0, 0]), u24(w - 1), u24(h - 1)])), // It moves and has round corners.
    chunk('ANIM', Buffer.alloc(6)),
    ...frames.map(f => chunk('ANMF', Buffer.concat([u24(f.x / 2), u24(f.y / 2), u24(f.w - 1), u24(f.h - 1), u24(f.ms), Buffer.from([0b10]), picture(f.data)])))]);
  return chunk('RIFF', body);
}

const scene = { cursor:[700, 420], step:-1, steps:8 };
// One line below the window for each step, with the time of day in Kansas.
async function caption(time, line) {
  await at(`2026-12-22T${time.replace(/^\d+/, hour => +hour + 6).padStart(5, '0')}:00Z`);
  Object.assign(scene, { time, line, step:scene.step + 1 });
}
async function look(page) {
  await page.mouse.move(...scene.cursor); // The page reacts to the pointer that people see.
  await page.evaluate(() => { document.activeElement?.blur(); document.querySelector('#notice').hidden = true; });
  scene.shot = await studio.evaluate(url => addShot(url), 'data:image/png;base64,' + (await page.screenshot()).toString('base64'));
}
async function show(ms, more) {
  const part = await studio.evaluate(frame => draw(frame), { ...scene, ...more });
  if (part) frames.push({ ...part, data:Buffer.from(part.data, 'base64'), ms }); else frames.at(-1).ms += ms;
}
// Move the pointer in a soft curve.
async function glide(to) {
  const [x, y] = scene.cursor;
  const turns = Math.max(6, Math.min(14, Math.round(Math.hypot(to[0] - x, to[1] - y) / 32)));
  for (let i = 1; i <= turns; i++) {
    const t = i / turns, e = t * t * (3 - 2 * t), bend = Math.sin(t * Math.PI) * 14;
    scene.cursor = [x + (to[0] - x) * e, y + (to[1] - y) * e - bend];
    await show(42);
  }
}
async function press(target, { dx = .5, dy = .5 } = {}) {
  const box = await target.boundingBox();
  await glide([box.x + box.width * dx, box.y + box.height * dy]);
  for (const ring of [.15, .45, .75]) await show(55, { ring });
  await target.click();
}
// Share a record the way its own app does, as one more file and a new list of files.
function publish(module, by, at, records) {
  const folder = join(root, 'outbox', module), list = join(folder, 'manifest.json'), manifest = JSON.parse(readFileSync(list));
  for (const [type, rev, record] of records) {
    const number = 1 + Math.max(0, ...manifest.files.map(f => f.name.split('.')).filter(([, t]) => t === type).map(([, , n]) => +n));
    const name = [module, type, String(number).padStart(6, '0'), 'jsonl'].join('.');
    const body = JSON.stringify({ spec:manifest.spec, site:manifest.site, module, type, id:record.id, rev, at, by, record:{ ...record, updated_at:at, updated_by:by } }) + '\n';
    writeFileSync(join(folder, name), body);
    manifest.files.push({ name, bytes:Buffer.byteLength(body), sha256:hash('sha256', body), records:1 });
  }
  writeFileSync(list, JSON.stringify(manifest) + '\n');
}

try {
  const dana = await open(size, 1);
  await signIn(dana, 'dana', '#setup');
  await hire(dana);
  await shareOut(dana);
  const sam = await open(size, scale);
  await signIn(sam, 'sam');
  const late = sam.locator('.task', { hasText:'Chase late delivery' });

  await caption('8:40', 'Twelve wheels are four days late, and nobody is on it yet.');
  await look(sam); await show(2600);
  await press(late.locator('[data-take]'));
  await sam.locator('#notice', { hasText:'This task is yours' }).waitFor();

  await caption('8:41', 'One click tells the whole team that Sam has it.');
  await look(sam); await show(2000);
  await press(late.locator('h4 button'));
  await sam.locator('#history li').first().waitFor();

  await caption('8:41', 'The task says what is wrong, what to check and where to look.');
  await look(sam); await show(3200);
  const drawer = sam.locator('dialog[open]'), note = sam.locator('#note textarea');
  await note.scrollIntoViewIfNeeded();
  await look(sam); await show(500);
  await press(note, { dx:.3 });

  await caption('8:55', 'A note tells everyone what the vendor said.');
  const words = 'Flint Hills: the last 12 wheels come today at noon.';
  for (let i = 3; i < words.length + 3; i += 3) { await note.fill(words.slice(0, i)); await look(sam); await show(75); }
  await show(700);
  await press(sam.getByRole('button', { name:'Add note' }));
  await sam.locator('#history', { hasText:'come today at noon' }).waitFor();
  await sam.locator('#history').scrollIntoViewIfNeeded();
  await look(sam); await glide([905, 420]); await show(2200);
  await press(sam.locator('.drawer-head [data-action=close]'));

  await caption('12:10', 'The wheels arrive. Lee books them in with Purchasing, as always.');
  await look(sam); await glide([890, 330]); await show(2800);
  const line = { item:'WHEEL-29', qty:12 }, noon = '2026-12-22T18:09:00.000Z';
  publish('shipping', 'u-8', noon, [['arrival', 1, { id:'AV-5012', status:'recorded', kind:'purchase', purchase_order:'PO-4002', shipment:null,
    arrived_date:'2026-12-22', carrier:'Central Plains Freight', tracking:'CPF-6212', lines:[{ line:1, po_line:1, ...line, damaged_qty:0, lot:null, serials:[] }] }]]);
  publish('purchasing', 'u-8', noon, [['receipt', 1, { id:'GR-6012', status:'posted', purchase_order:'PO-4002', arrival:'AV-5012', received_date:'2026-12-22', received_by:'u-8',
    lines:[{ po_line:1, ...line, bin:'SHOP/A-2' }] }],
  ['purchase_order', 3, { id:'PO-4002', status:'received', vendor:'VEN-3002', requisition:'PR-3002', author:'u-3', approvers:['u-4'], due_date:'2026-12-18',
    lines:[{ line:1, item:'WHEEL-29', description:'Trail wheel · 29 in', unit:'each', qty:48, price:8700, currency:'USD', mr:'MR-1002', received_qty:48 }] }]]);

  await caption('12:14', 'The task has finished by itself. Nobody ticked a box.');
  await sam.locator('[data-action=refresh]').click();
  await sam.locator('.panel >> nth=0').getByText('Chase late delivery').waitFor({ state:'detached' });
  await look(sam); await show(2600);
  await press(sam.locator('.nav[data-page=all]'));
  await look(sam); await show(400);
  await press(sam.locator('[data-filter=finished]'));
  await look(sam); await show(2200);
  await press(sam.locator('.nav[data-page=orders]'));

  await caption('12:15', 'And the order shows what comes next, for everybody.');
  await look(sam); await show(1200);
  await press(sam.locator('[data-sale="DS-2002"]').first());
  await sam.getByText('Linked records').waitFor();
  await look(sam); await show(3400);
  await press(sam.locator('.drawer-head [data-action=close]'));
  await sam.locator('.nav[data-page=all]').click();
  await look(sam); await show(300);
  await press(sam.locator('[data-view=calendar]'));

  await caption('12:16', 'The whole week on one page, for everyone.');
  await sam.locator('.export-row').evaluate(el => scrollTo(0, el.getBoundingClientRect().top + scrollY - 10));
  scene.cursor = [640, 90];
  await look(sam); await show(2600);
  const sale = await sam.getByRole('button', { name:'Pack and ship sale, DS-2002' }).boundingBox();
  await glide([sale.x + sale.width / 2, sale.y + sale.height / 2]);
  await look(sam); await show(4600);

  const file = film();
  writeFileSync(new URL('../docs/screens/walkthrough.webp', import.meta.url), file);
  console.log(`Saved ${frames.length} frames, ${(frames.reduce((n, f) => n + f.ms, 0) / 1000).toFixed(1)} seconds, ${Math.round(file.length / 1024)} KB.`);
} finally { await stop(); }
