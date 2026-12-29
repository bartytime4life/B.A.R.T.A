// What check.mjs and wiki.mjs both need to know about the documentation's pages.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const ROOT = resolve(import.meta.dirname, '..', '..');
export const REPO = 'https://github.com/bartytime4life/B.A.R.T.A';
export const read = file => readFileSync(join(ROOT, file), 'utf8');
const pages = folder => readdirSync(join(ROOT, folder)).filter(name => name.endsWith('.md')).map(name => `${folder}/${name}`);
export const PAGES = ['README.md', ...pages('docs'), ...pages('wiki')];

// Code is not prose: blank it out, but keep the line count.
export const prose = text => text.replace(/```[\s\S]*?```/g, code => code.replace(/[^\n]/g, ' ')).replace(/`[^`\n]*`/g, code => ' '.repeat(code.length));

// Every address in a page: [text](here), src="here", srcset="here" and href="here".
export const LINK = /(\]\(|(?:src|srcset|href)=")([^)"\s]+)([)"])/g;

// The anchor GitHub gives a heading.
export const slug = heading => heading.trim().replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '').toLowerCase()
  .replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
export function anchors(text) {
  const seen = new Map(), found = new Set();
  for (const [, heading] of text.replace(/```[\s\S]*?```/g, '').matchAll(/^#{1,6}\s+(.+)$/gm)) {
    const base = slug(heading), times = seen.get(base) ?? 0;
    seen.set(base, times + 1);
    found.add(times ? `${base}-${times}` : base);
  }
  for (const [, id] of text.matchAll(/\b(?:id|name)="([^"]+)"/g)) found.add(id);
  return found;
}
