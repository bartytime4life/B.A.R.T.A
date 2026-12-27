// The guides, the help and the wiki make promises about the app. These tests
// fail when a link breaks, or when the app gains something nobody described.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { kinds } from '../lib/steps.mjs';
import { build, follow, groups, links, read } from '../scripts/wiki.mjs';

const list = folder => readdirSync(new URL(`../${folder}/`, import.meta.url)).map(name => folder + '/' + name);
const guides = ['README.md', ...list('docs').filter(name => name.endsWith('.md'))];
const outside = link => /^(https?|mailto):/.test(link);

test('every link in the guides leads somewhere, and every picture says what it shows', () => {
  for (const file of guides) {
    for (const link of links(file)) if (!outside(link)) follow(file, link);
    const text = read(file);
    for (const [tag] of text.matchAll(/<img\b[^>]*>|!\[[^\]]*\]\(/g))
      assert.match(tag, tag.startsWith('<') ? /\balt="[^"]{10,}"/ : /^!\[[^\]]{10,}\]/, `${file}: ${tag.slice(0, 90)}`);
    // A dark picture needs its light twin, for people and pages without dark mode.
    for (const [, dark, light] of text.matchAll(/srcset="([^"]+)-dark\.svg">\s*<img src="([^"]+)-light\.svg"/g)) assert.equal(dark, light, file);
  }
});

test('every guide is on the wiki and in the list of guides', () => {
  const onWiki = Object.values(groups).flatMap(Object.keys);
  const own = guides.map(file => file.replace('docs/', '')).filter(name => !['README.md', 'wiki-home.md'].includes(name));
  assert.deepEqual([...onWiki].sort(), [...new Set(own)].sort());
  for (const file of ['README.md', 'docs/README.md'])
    for (const name of onWiki) assert(links(file).some(link => link.split('#')[0].endsWith(name)), `${file} does not mention ${name}`);
  const { pages, pictures } = build();
  assert.equal(pages.size, onWiki.length + 3);
  assert(pictures.includes('art/banner.svg'));
  // Relative links work in the repository but not on the wiki.
  for (const [name, text] of pages) {
    assert.doesNotMatch(text.replace(/```[\s\S]*?```|`[^`]*`/g, ''), /(?:\]\(|(?:src|srcset|href)=")(?!https?:|#)/, name);
    assert.doesNotMatch(text, /^# /, name + ' repeats its title');
  }
});

test('the settings guide names every setting and invents none', () => {
  const code = ['server.mjs', 'lib/config.mjs', 'lib/paperwork.mjs', 'lib/central-backup.mjs', 'local-qwen.cjs'].map(read).join('\n');
  const settings = new Set([...code.matchAll(/env\.((?:WORKFLOW|CENTRAL|SUITE)_[A-Z_]+)/g)].map(m => m[1]));
  for (const app of ['SALES', 'DESK', 'PURCHASING', 'SHIPPING', 'LEDGER', 'OPERATIONS', 'MAINTENANCE', 'SAFETY', 'TRAINING', 'PAYROLL', 'PORTAL', 'BARTA']) settings.add(`WORKFLOW_${app}_URL`);
  const described = new Set([...read('docs/settings.md').matchAll(/`((?:WORKFLOW|CENTRAL|SUITE)_[A-Z_]+)`/g)].map(m => m[1]));
  assert.deepEqual([...described].sort(), [...settings].sort());
});

test('the task guide describes every task', () => {
  // Names that no task shows. Workflow has its own task for the first three,
  // and the shared bill rules in lib/payables.mjs name the last two.
  const unseen = new Set(['Release date passed', 'Receipt awaits a bill', 'Arrival lacks a published receipt link',
    kinds.bill.title, kinds.bill_hold.title]);
  const names = new Set([
    ...['lib/steps.mjs', 'lib/payables.mjs', 'lib/sales.mjs', 'lib/waiting.mjs'].flatMap(file => [...read(file).matchAll(/\btitle ?[:=] ?([^,;]+)/g)]
      .flatMap(([, value]) => [...value.matchAll(/'([A-Z][^']+)'/g)].map(m => m[1].trim()))),
    ...[...read('src/reconcile.mjs').matchAll(/flag\('\w+', '([^']+)'/g)].map(m => m[1]),
    ...[...read('lib/project.mjs').matchAll(/id: 'coverage:\w+'[^}]*?title: '([^']+)'/g)].map(m => m[1])
  ]);
  assert(names.size > 40, 'The names were not found in the code.');
  const guide = read('docs/tasks.md');
  for (const name of names) assert(unseen.has(name) !== guide.includes('**' + name), name);
});

test('the help page has every topic and nothing that needs a server', () => {
  const page = read('public/help.html'), app = read('public/app.js');
  const topics = new Set([...page.matchAll(/ id="([^"]+)"/g)].map(m => m[1]));
  const views = /const pages = \{([^}]+)\}/.exec(app)[1].match(/\w+(?=:)/g);
  for (const topic of [...views, 'start', 'sign-in', ...[...page.matchAll(/href="#([^"]+)"/g)].map(m => m[1])]) assert(topics.has(topic), topic);
  assert.doesNotMatch(page, /<script|<style| style=| on\w+=|(?:src|href)="\//);
  for (const [, link] of page.matchAll(/href="https:\/\/github\.com\/bartytime4life\/B\.A\.R\.T\.A\/blob\/main\/apps\/Workflow\/([^"]+)"/g)) follow('README.md', link);
});

test('the files the customer demo kit copies are still here', () => {
  // Central Storage Backup packs these for people who want to look without installing anything.
  for (const file of ['docs/late-delivery.html', 'docs/workflow-brief.pdf', 'docs/screens/my-work.webp'])
    assert(existsSync(new URL('../' + file, import.meta.url)), file);
});

test('the pictures are safe to show and small enough for the suite’s installer', () => {
  const pictures = [...list('docs/art'), ...list('docs/screens')];
  for (const file of pictures.filter(name => name.endsWith('.svg')))
    assert.doesNotMatch(read(file), /<script|<foreignObject|<text\b|@import|\son\w+=|(?:href|src)="(?!#)|url\((?!#)/i, file);
  const used = guides.map(read).join('\n') + read('public/help.html');
  for (const file of pictures) assert(used.includes(file.replace('docs/', '')) || file.endsWith('/social-preview.jpg'), file + ' is not used');
  assert(pictures.reduce((sum, file) => sum + statSync(new URL('../' + file, import.meta.url)).size, 0) < 8e6);
});
