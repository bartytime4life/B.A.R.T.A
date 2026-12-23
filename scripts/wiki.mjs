// Build the GitHub wiki from docs/ and check every link on the way.
//   node scripts/wiki.mjs [folder]      default: dist/wiki
// The folder can be a clone of the wiki. Pages that no guide makes are left alone.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { posix, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const repo = 'https://github.com/bartytime4life/Workflow';
const wiki = repo + '/wiki';
// The wiki keeps its own copies, so a page and its pictures always match.
const media = 'https://raw.githubusercontent.com/wiki/bartytime4life/Workflow/';

// Page names become addresses and titles. Changing one breaks people's bookmarks.
export const groups = {
  'See it': { 'tour.md':'Product tour', 'gallery.md':'Data gallery', 'faq.md':'Questions and answers', 'history.md':'History' },
  'Set it up': { 'install.md':'Install', 'setup.md':'Connect and share', 'settings.md':'Settings',
    'backup-and-updates.md':'Backups and updates', 'uninstall.md':'Uninstall' },
  'Use it': { 'user-guide.md':'User guide', 'tasks.md':'What creates a task', 'troubleshooting.md':'Troubleshooting',
    'glossary.md':'Words we use' },
  'Understand it': { 'how-it-works.md':'How it works', 'suite.md':'The Business Suite', 'security.md':'Security and privacy' },
  'Work on it': { 'development.md':'Development', 'operations.md':'Bundled Operations checks' }
};
const pages = new Map(Object.values(groups).flatMap(group =>
  Object.entries(group).map(([file, title]) => ['docs/' + file, title])));
const address = title => wiki + '/' + title.replaceAll(' ', '-');

export const read = file => readFileSync(resolve(root, file), 'utf8').replaceAll('\r\n', '\n');
const outsideCode = text => text.replace(/^( *)(`{3,})[^\n]*\n[\s\S]*?^\1\2 *$/gm, '').replace(/`[^`\n]*`/g, code => ' '.repeat(code.length));

// The names GitHub gives to headings, so that a link to a section can be checked.
const anchors = new Map();
export function headings(file) {
  if (!anchors.has(file)) {
    const names = new Set();
    for (const [, line] of read(file).replace(/^( *)(`{3,})[^\n]*\n[\s\S]*?^\1\2 *$/gm, '').matchAll(/^#{1,6} (.+?) *$/gm)) {
      const name = line.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '').toLowerCase()
        .replace(/[^\p{L}\p{N}\s_-]/gu, '').replaceAll(' ', '-');
      let unique = name;
      for (let i = 1; names.has(unique); i++) unique = name + '-' + i;
      names.add(unique);
    }
    anchors.set(file, names);
  }
  return anchors.get(file);
}

// Every link and picture in a guide: Markdown links, and src, srcset and href in HTML.
export const linkPattern = /(\]\()([^)\s]+)(\))|(\b(?:src|srcset|href)=")([^"]+)(")/g;
export function links(file) {
  return [...outsideCode(read(file)).matchAll(linkPattern)].map(m => m[2] ?? m[5]);
}

// Where a link leads, seen from the file it is in. Throws if there is nothing there.
export function follow(file, link) {
  const [path, anchor] = link.split('#');
  const target = path ? posix.join(posix.dirname(file), decodeURI(path)) : file;
  if (!existsSync(resolve(root, target))) throw Error(`${file} links to ${link}, which does not exist`);
  if (anchor && !(target.endsWith('.md') && headings(target).has(anchor))) throw Error(`${file} links to ${link}, but there is no such heading`);
  return { target, anchor };
}

const pictures = new Set();
function onWiki(file, link) {
  if (/^(https?:|mailto:)/.test(link)) return link;
  const { target, anchor } = follow(file, link), hash = anchor ? '#' + anchor : '';
  if (target === file && anchor) return hash;
  if (pages.has(target)) return address(pages.get(target)) + hash;
  if (['README.md', 'docs/README.md'].includes(target)) return target === 'README.md' && anchor ? repo + hash : wiki;
  const [, picture] = /^docs\/((?:art|screens)\/.+)$/.exec(target) ?? [];
  if (!picture) return `${repo}/${target.includes('.') || !target.endsWith('/') ? 'blob' : 'tree'}/main/${target}${hash}`;
  pictures.add(picture);
  return media + picture;
}
const convert = (file, text = read(file)) => {
  const code = [];
  const kept = text.replace(/^( *)(`{3,})[^\n]*\n[\s\S]*?^\1\2 *$|`[^`\n]*`/gm, part => `\0${code.push(part) - 1}\0`);
  return kept.replace(linkPattern, (_, a, link, b, c, attribute, d) => (a ?? c) + onWiki(file, link ?? attribute) + (b ?? d))
    .replace(/\0(\d+)\0/g, (_, n) => code[n]);
};

export function build() {
  const out = new Map();
  // GitHub prints the page name above the text, so the first heading goes.
  for (const [file, title] of pages) out.set(title.replaceAll(' ', '-') + '.md', convert(file).replace(/^# .+\n+/, ''));
  out.set('Home.md', convert('docs/wiki-home.md').replace(/^# .+\n+/, ''));
  out.set('_Sidebar.md', `### [Workflow](${wiki})\n\n` + Object.entries(groups).map(([group, files]) =>
    `**${group}**\n\n` + Object.values(files).map(title => `- [${title}](${address(title)})`).join('\n')).join('\n\n') +
    `\n\n**More**\n\n- [Code and downloads](${repo})\n- [Report a problem](${repo}/issues)\n`);
  out.set('_Footer.md', `[Workflow](${repo}) by [Barta AI Solutions](https://bartaaisolutions.com). Smoky Hill Cycles and all records in the pictures are fictional. ` +
    `These pages are made from the [guides in the repository](${repo}/tree/main/docs), so please edit them there.\n`);
  return { pages:out, pictures:[...pictures].sort() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = resolve(process.argv[2] ?? resolve(root, 'dist/wiki'));
  const { pages:files, pictures:used } = build();
  mkdirSync(folder, { recursive:true });
  for (const [name, text] of files) writeFileSync(resolve(folder, name), text);
  for (const picture of used) {
    mkdirSync(resolve(folder, posix.dirname(picture)), { recursive:true });
    copyFileSync(resolve(root, 'docs', picture), resolve(folder, picture));
  }
  // Only this program fills these two folders, so what no page uses can go.
  for (const dir of ['art', 'screens']) for (const name of existsSync(resolve(folder, dir)) ? readdirSync(resolve(folder, dir)) : [])
    if (!used.includes(dir + '/' + name)) rmSync(resolve(folder, dir, name));
  const others = readdirSync(folder).filter(name => name.endsWith('.md') && !files.has(name));
  if (others.length) console.log('Not made from a guide, left alone: ' + others.join(', '));
  console.log(`Wrote ${files.size} pages and ${used.length} pictures to ${folder}`);
}
