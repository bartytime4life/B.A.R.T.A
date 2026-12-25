// Bring what is new on each app's own main branch into apps/, keeping its history, and update suite.json.
//   node tools/sync.mjs             bring it in, on the current branch
//   node tools/sync.mjs --check     only say which apps are behind or edited here, exit 1 if any are
//   node tools/sync.mjs Sales ...   either one, for the named folders only
// The switch in docs/switch-over.md is done, so change the apps here. Use this only if one still changed in its old repository.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const list = join(root, 'suite.json');
const suite = JSON.parse(readFileSync(list, 'utf8'));
const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
const isMerged = commit => {
  try { execFileSync('git', ['-C', root, 'merge-base', '--is-ancestor', commit, 'HEAD'], { stdio: 'ignore' }); return true; }
  catch { return false; }
};
const stop = message => { console.error(message); process.exit(2); };

const args = process.argv.slice(2);
const check = args.includes('--check');
const names = args.filter(arg => arg !== '--check');
const unknown = names.filter(name => !(name in suite));
if (unknown.length) stop('Not in suite.json: ' + unknown.join(', '));
if (git('rev-parse', '--is-shallow-repository') === 'true') stop('This copy has no full history. Run git fetch --unshallow first.');
if (!check && git('status', '--porcelain')) stop('Commit or set aside your changes first.');

let findings = 0;
for (const app of names.length ? names : Object.keys(suite)) {
  const folder = 'apps/' + app;
  git('fetch', '--quiet', '--no-tags', `https://github.com/bartytime4life/${app}.git`, 'refs/heads/main');
  const latest = git('rev-parse', 'FETCH_HEAD');
  const short = latest.slice(0, 10);
  if (!isMerged(latest)) {
    if (check) {
      findings++;
      console.log(`${app}: behind, its main is at ${short}`);
      continue;
    }
    try {
      git('merge', '--quiet', '--no-edit', '-X', 'subtree=' + folder, '-m', `Update ${app} to ${short}`, latest);
    } catch {
      stop(`${app}: ${short} conflicts with a change made here. Resolve and commit it, or undo it with git merge --abort.`);
    }
    suite[app] = { commit: latest, history: Number(git('rev-list', '--count', latest)) };
    writeFileSync(list, JSON.stringify(suite, null, 2) + '\n');
    git('commit', '--quiet', '--amend', '--no-edit', '--', 'suite.json');
    console.log(`${app}: updated to ${short}`);
  }
  // Until the switch the app's own repository is the real one, so the two must match exactly.
  if (git('rev-parse', 'HEAD:' + folder) !== git('rev-parse', latest + '^{tree}')) {
    findings++;
    console.log(`${app}: has changes here that are not in its own repository`);
  } else if (check) console.log(`${app}: same as its main, ${short}`);
}
if (findings) process.exitCode = 1;
