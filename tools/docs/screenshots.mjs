// Take every app's documentation screenshots from the sample data. Needs Playwright with Chromium.
//   node front-door/server.mjs --demo          in one window, then choose Start all
//   node tools/docs/screenshots.mjs [name...]  in another. Without names it takes them all.
// Pictures are saved as WebP in docs/images/screens. Only sample ports are opened, never the live ones.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = resolve(import.meta.dirname, '../../docs/images/screens');
const banner = pathToFileURL(resolve(import.meta.dirname, 'banner.html')).href;
mkdirSync(out, { recursive: true });

const tap = (name, role = 'button') => p => p.getByRole(role, { name }).first().click();
const text = value => p => p.getByText(value, { exact: true }).first().click();
const css = selector => p => p.locator(selector).first().click();
const riley = tap(/Riley Brooks/);
const phone = { width: 390, height: 844 };

// name: [port and path, steps..., options]
const shots = {
  'launcher': ['4301/', { height: 1150 }],
  'helpdesk': ['4301/it.html'],
  'marketing': ['4301/marketing.html'],
  'sales-orders': ['4361/'],
  'sales-insights': ['4361/', css('[data-page=insights]')],
  'sales-order': ['4361/', text('SO-1008')],
  'desk-overview': ['4386/'],
  'desk-inventory': ['4386/', tap('Inventory')],
  'desk-planner': ['4386/planning.html'],
  'purchasing-home': ['4321/', riley],
  'purchasing-orders': ['4321/', riley, tap(/^Purchase orders/)],
  'shipping-expected': ['4341/'],
  'shipping-toship': ['4341/', tap('To ship')],
  'accounting-home': ['8770/demo'],
  'accounting-reconcile': ['8770/demo', css('[data-page="6"]')],
  'accounting-income': ['8770/demo', css('[data-page="4"]')],
  'support-today': ['4441/'],
  'support-products': ['4441/#products'],
  'support-case': ['4441/#cases', text('Two racks with a stuck latch')],
  'workflow-mine': ['4371/'],
  'workflow-orders': ['4371/', css('[data-page=orders]')],
  'workflow-command': ['4371/', text('Executive Command Center →')],
  'workflow-pulse': ['4371/', css('[data-page=orders]'), text('Operations Pulse')],
  'workflow-twin': ['4371/', css('[data-page=orders]'), text('Facility twin')],
  'workflow-decision': ['4371/', css('[data-page=orders]'), text('Decision Center demo')],
  'operations-overview': ['4351/'],
  'operations-orders': ['4351/#orders'],
  'operations-checks': ['4351/#checks'],
  'maintenance-overview': ['4389/'],
  'maintenance-orders': ['4389/#orders'],
  'maintenance-equipment': ['4389/#assets'],
  'safety-register': ['4411/'],
  'safety-injuries': ['4411/', css('[data-page=injuries]')],
  'safety-chemicals': ['4411/', css('[data-page=chemicals]')],
  'training-overview': ['4401/'],
  'training-matrix': ['4401/', tap('Matrix')],
  'training-library': ['4401/', tap('Library')],
  'payroll-overview': ['4421/'],
  'payroll-taxes': ['4421/', tap('Taxes')],
  'payroll-reports': ['4421/', tap('Reports')],
  'portal-home': ['4431/'],
  'portal-setup': ['4431/#setup-look'],
  'portal-timeoff': ['4431/#s-timeoff'],
  'phone-sales': ['4361/', phone],
  'phone-shipping': ['4341/', phone],
  'phone-workflow': ['4371/', phone],
  'phone-maintenance': ['4389/', phone],
  'phone-portal': ['4431/', phone],
  // The top of the README. It is made of the pictures above, so it comes last.
  'banner': [banner, { width: 1280, height: 600 }],
};

const wanted = process.argv.slice(2);
const unknown = wanted.filter(name => !shots[name]);
if (unknown.length) throw new Error('No such picture: ' + unknown.join(', '));
const browser = await chromium.launch();
const encoder = await browser.newPage();
let failed = 0;
for (const [name, [path, ...steps]] of Object.entries(shots)) {
  if (wanted.length && !wanted.includes(name)) continue;
  const size = { width: 1440, height: 900, ...(typeof steps.at(-1) === 'object' ? steps.pop() : {}) };
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 2, reducedMotion: 'reduce',
    ...(size.width < 500 ? { isMobile: true, hasTouch: true } : {}) });
  const page = await context.newPage();
  try {
    await page.goto(path.startsWith('file:') ? path : 'http://127.0.0.1:' + path);
    await page.waitForTimeout(1500);
    for (const step of steps) { await step(page); await page.waitForTimeout(1200); }
    await page.mouse.move(size.width - 2, size.height - 2);
    const png = (await page.screenshot({ omitBackground: true })).toString('base64');
    // Chromium encodes the WebP, so no image package is needed.
    const webp = await encoder.evaluate(async data => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + data;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width; canvas.height = image.height;
      canvas.getContext('2d').drawImage(image, 0, 0);
      return canvas.toDataURL('image/webp', 0.82).split(',')[1];
    }, png);
    writeFileSync(join(out, name + '.webp'), Buffer.from(webp, 'base64'));
    console.log('saved', name);
  } catch (error) {
    failed++;
    console.error('FAILED', name, error.message.split('\n')[0]);
  }
  await context.close();
}
await browser.close();
process.exitCode = failed ? 1 : 0;
