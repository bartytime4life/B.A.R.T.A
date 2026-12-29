// Check the README, docs/ and wiki/: every link, heading, picture and description.
//   node tools/docs/check.mjs            what is in the repository
//   node tools/docs/check.mjs --online   also ask every outside address
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { LINK, PAGES, REPO, ROOT, anchors, prose, read } from './lib.mjs';

const problems = [], outside = new Map(), pictures = new Set();
let links = 0;
for (const page of PAGES) {
  const text = read(page), words = prose(text);
  const say = message => problems.push(`${page}: ${message}`);
  if (!/^wiki\/_|^README/.test(page) && (words.match(/^# /gm) ?? []).length !== 1) say('needs exactly one # heading');
  if (/\{\{|TODO|FIXME/.test(words)) say('has unfinished text');
  for (const [, , target] of words.matchAll(LINK)) {
    links++;
    if (/^(https?:|mailto:)/.test(target)) { outside.set(target, page); continue; }
    const [path, hash] = target.split('#');
    const file = path ? normalize(join(dirname(page), decodeURI(path))) : page;
    if (file.startsWith('..') || !existsSync(join(ROOT, file))) { say(`${target} does not exist`); continue; }
    if (/\.(svg|webp|png|gif)$/.test(file)) pictures.add(file);
    if (hash && file.endsWith('.md') && !anchors(read(file)).has(hash)) say(`${target} has no such heading`);
  }
  for (const [tag] of words.matchAll(/<img\b[^>]*>/g)) if (!/\balt="[^"]+"/.test(tag)) say(`a picture has no description: ${tag}`);
  if (/!\[\]\(/.test(words)) say('a picture has no description');
  for (const [, light, dark] of words.matchAll(/([\w-]+)-light\.svg|([\w-]+)-dark\.svg/g)) {
    if (!words.includes(`${light ?? dark}-${light ? 'dark' : 'light'}.svg`)) say(`${light ?? dark} needs a light and a dark picture`);
  }
}
const kept = ['screens', 'graphics'].flatMap(folder => readdirSync(join(ROOT, 'docs/images', folder)).map(name => `docs/images/${folder}/${name}`));
for (const file of kept) {
  if (!pictures.has(file)) problems.push(`${file}: no page uses it`);
  if (file.endsWith('.svg') && /<script|href="http/.test(readFileSync(join(ROOT, file), 'utf8'))) problems.push(`${file}: must not load anything`);
  if (statSync(join(ROOT, file)).size > 600_000) problems.push(`${file}: is over 600 KB`);
}
const sidebar = read('wiki/_Sidebar.md');
for (const page of PAGES) {
  const name = page.replace('wiki/', '');
  if (page.startsWith('wiki/') && !/^(_|README)/.test(name) && !sidebar.includes(`(${name})`)) problems.push(`${page}: is not in the sidebar`);
}
if (process.argv.includes('--online')) {
  for (const [address, page] of outside) {
    if (address === `${REPO}/wiki`) continue; // It answers 404 until the first page exists.
    const reply = await fetch(address, { headers: { 'user-agent': 'Mozilla/5.0' } }).catch(error => ({ status: error.message }));
    reply.body?.cancel();
    if (reply.status !== 200) problems.push(`${page}: ${address} answered ${reply.status}`);
  }
}
for (const problem of problems) console.error(problem);
console.log(`${PAGES.length} pages, ${links} links, ${pictures.size} pictures, ${outside.size} outside addresses, ${problems.length} problems`);
process.exitCode = problems.length ? 1 : 0;
