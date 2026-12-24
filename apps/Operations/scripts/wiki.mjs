// Build the GitHub wiki from docs/, which is the only copy of the guides.
//   node scripts/wiki.mjs [folder]    dist/wiki without one
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const repo = 'https://github.com/bartytime4life/Operations';
const media = 'https://raw.githubusercontent.com/bartytime4life/Operations/main/';

export const groups = {
  'Deciding': {
    'tour.md': 'Product tour', 'gallery.md': 'Data gallery', 'demo.md': 'Demo and pilot plan',
    'faq.md': 'Questions before you choose', 'suite.md': 'The Business Suite', 'security.md': 'Security and privacy'
  },
  'Setting up': {
    'install.md': 'Install and launch', 'connect.md': 'Connect the suite', 'settings.md': 'Settings',
    'backups.md': 'Backups and drafts', 'uninstall.md': 'Move or uninstall'
  },
  'Using it': {
    'user-guide.md': 'Review a shift', 'reports.md': 'Metrics and reports', 'checks.md': 'The 23 checks',
    'how-it-works.md': 'How it works', 'troubleshooting.md': 'Troubleshooting', 'glossary.md': 'Glossary'
  },
  'Behind it': {
    'history.md': 'Project history', 'verification.md': 'Tests against the real apps', 'development.md': 'Development'
  }
};
export const titles = Object.assign({ 'README.md': 'Home' }, ...Object.values(groups));
// A page's address follows its title. This one was published under another name, and links to it should keep working.
const published = { 'demo.md': 'Client-demo' };
export const pageName = file => published[file] ?? titles[file].replaceAll(' ', '-');
const pageUrl = file => file === 'README.md' ? repo + '/wiki' : repo + '/wiki/' + pageName(file);

// Full addresses work from every wiki page and in a downloaded copy of the wiki.
function address(link) {
  if (/^(https?:|mailto:|#)/.test(link)) return link;
  const [path, anchor] = link.split('#');
  const file = posix.join('docs', path), hash = anchor ? '#' + anchor : '';
  const directory = statSync(join(root, file)).isDirectory();
  if (file.startsWith('docs/assets/')) return media + file;
  if (Object.hasOwn(titles, path)) return pageUrl(path) + hash;
  return repo + (directory ? '/tree/main/' : '/blob/main/') + file + hash;
}

function page(file) {
  const text = readFileSync(join(root, 'docs', file), 'utf8').replaceAll('\r\n', '\n');
  // GitHub prints the page name as the title, so ours would repeat it. Wikis are not documented to show alerts.
  const body = (published[file] ? text : text.replace(/^# .*\n+/, ''))
    .replace(/^> \[!([A-Z])([A-Z]+)\]$/gm, (_, first, rest) => `> **${first}${rest.toLowerCase()}**\n>`);
  return body.split(/(^ *```[\s\S]*?^ *```$)/m).map((part, i) => i % 2 ? part : part
    .replace(/\]\(([^)\s]+)\)/g, (_, link) => '](' + address(link) + ')')
    .replace(/\b(href|src|srcset)="([^"]+)"/g, (_, name, link) => `${name}="${address(link)}"`)).join('');
}

export function build() {
  const pages = new Map(Object.keys(titles).map(file => [pageName(file), page(file)]));
  pages.set('_Sidebar', `### [Operations](${repo}/wiki)\n\n` + Object.entries(groups).map(([name, files]) =>
    `**${name}**\n` + Object.entries(files).map(([file, title]) => `- [${title}](${pageUrl(file)})`).join('\n')).join('\n\n') + '\n');
  pages.set('_Footer', `[Operations on GitHub](${repo}) · [Two-page brief](${repo}/blob/main/docs/Operations-brief.pdf) · ` +
    `[Barta AI Solutions](https://bartaaisolutions.com) · Built from the [guides in the repository](${repo}/tree/main/docs). Pictures show sample data.\n`);
  return pages;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = process.argv[2] ?? join(root, 'dist', 'wiki');
  mkdirSync(folder, { recursive: true });
  // Pages that people added to the wiki under other names stay as they are.
  for (const [name, text] of build()) writeFileSync(join(folder, name + '.md'), text);
  // The first wiki handed out its own copy of the brief. Keep that address current.
  copyFileSync(join(root, 'docs', 'Operations-brief.pdf'), join(folder, 'Operations-brief.pdf'));
  console.log('Built ' + Object.keys(titles).length + ' wiki pages in ' + folder);
}
