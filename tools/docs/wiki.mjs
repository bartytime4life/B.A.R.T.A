// Turn wiki/ into the pages of the GitHub wiki.
//   node tools/docs/wiki.mjs <folder>
// The folder is an empty one, or a clone of B.A.R.T.A.wiki.git. Pages and pictures already there are replaced.
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, normalize, resolve } from 'node:path';
import { LINK, PAGES, REPO, ROOT, read } from './lib.mjs';

const out = process.argv[2] && resolve(process.argv[2]);
if (!out) throw new Error('Name a folder: node tools/docs/wiki.mjs <folder>');
if (out === ROOT || ROOT.startsWith(out + '/') || out.startsWith(ROOT + '/')) throw new Error('Choose a folder outside the repository');
if (existsSync(out) && readdirSync(out).some(name => !/^(\.git|images|.+\.md)$/.test(name))) throw new Error(`${out} holds something else`);
mkdirSync(join(out, 'images'), { recursive: true });
for (const name of readdirSync(out)) if (name.endsWith('.md')) rmSync(join(out, name));
for (const name of readdirSync(join(out, 'images'))) rmSync(join(out, 'images', name));

const pictures = new Map();
const pages = PAGES.filter(page => page.startsWith('wiki/') && page !== 'wiki/README.md');
for (const page of pages) {
  const text = read(page).replace(LINK, (whole, before, target, after) => {
    if (/^(https?:|mailto:|#)/.test(target)) return whole;
    const [path, hash] = target.split('#');
    const file = normalize(join(dirname(page), path)).replaceAll('\\', '/'), tail = hash ? `#${hash}` : '';
    if (/\.(svg|webp|png|gif)$/.test(file)) {
      const name = basename(file);
      if ((pictures.get(name) ?? file) !== file) throw new Error(`Two pictures are called ${name}`);
      pictures.set(name, file);
      return `${before}https://raw.githubusercontent.com/wiki/${new URL(REPO).pathname.slice(1)}/images/${name}${after}`;
    }
    if (pages.includes(file)) return `${before}${REPO}/wiki/${basename(file, '.md')}${tail}${after}`;
    return `${before}${REPO}/blob/main/${file}${tail}${after}`;
  });
  // GitHub prints the page's name above it, so the first heading would show twice.
  writeFileSync(join(out, basename(page)), text.replace(/^# .+\n+/, ''));
}
for (const [name, file] of pictures) copyFileSync(join(ROOT, file), join(out, 'images', name));
console.log(`${pages.length} pages and ${pictures.size} pictures are in ${out}`);
