// Read-only, network-free check of the source imports recorded by tools/sync.mjs.
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {catalog, repository} from '../front-door/lib/catalog.mjs';

const root = join(import.meta.dirname, '..');
const git = (...args) => execFileSync('git', ['-C',root,...args], {
  encoding:'utf8', stdio:['ignore','pipe','pipe'], env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1'}
}).trim();
if (git('rev-parse','--is-shallow-repository') !== 'false')
  throw Error('A complete checkout history is required.');
const suite = JSON.parse(git('show','HEAD:suite.json'));
const entries = Object.entries(suite);
if (!entries.length) throw Error('No imports recorded.');
const folders = git('ls-tree','-d','--name-only','HEAD:apps').split('\n');
const errors = [];
for (const folder of folders) if (!Object.hasOwn(suite,folder)) errors.push('Unrecorded folder: '+folder);
for (const [name,record] of entries) {
  try {
    if (!folders.includes(name) || !/^[a-zA-Z0-9_-]+$/.test(name)) throw Error('Missing or invalid app folder');
    if (!/^[a-f0-9]{40}$/.test(record.commit)) throw Error('Invalid import SHA');
    git('merge-base','--is-ancestor',record.commit,'HEAD');
    const count = Number(git('rev-list','--count',record.commit));
    if (count !== record.history) throw Error('History count differs from manifest');
    const current = git('rev-parse','HEAD:apps/'+name);
    const imported = git('rev-parse',record.commit+'^{tree}');
    console.log(name, record.commit, current === imported ? 'same tree' : 'suite tree differs, review local changes');
  } catch (err) { errors.push(name+': '+err.message); }
}
for (const app of catalog) {
  if (!folders.some(name=>repository(app)==='https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/'+name))
    errors.push('Invalid launcher destination: '+app.id);
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode=1;
} else {
  console.log('Verified',entries.length,'recorded histories. Remote branches, wikis and release assets are outside this check.');
}
