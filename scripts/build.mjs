// Writes docs/demo.html (the whole portal in one file, for a browser without a server)
// and docs/content.md (the content guide). With --check it only compares them.
import { readFileSync, writeFileSync } from 'node:fs';
import { types, groups, blueprints, layouts } from '../public/catalog.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
/** Modules become one script: names are unique across files, so imports and exports can go. */
const plain = name => '// ---- ' + name + '\n' + read('public/' + name).replace(/^import [^;]*;\n/gm, '').replace(/^export (?=const|function|class|async)/gm, '').trim();

const bridge = `// ---- Stands in for the server. Everything lives in this page and is gone after a reload.
const localTables = memoryTables(), localEngine = createEngine(localTables), localFiles = new Map();
seed(localEngine, localTables);
let localLogin = 'ana';
const localState = preview => {
  const me = localEngine.person(localLogin), out = localEngine.state(me, preview ?? undefined);
  if (me.role === 'admin') { out.accounts = {}; out.backup = { sample: true }; out.links = {}; }
  // The pages get a copy, as they would from a server.
  return JSON.parse(JSON.stringify({ ...out, demo: true }));
};
globalThis.PORTAL_LOCAL = {
  fileUrl: id => localFiles.get(id) ?? '', state: async preview => localState(preview), screen: async () => JSON.parse(JSON.stringify(localEngine.screen(localEngine.settings().screen.key || (localEngine.act(localEngine.person('ana'), { action: 'screen-link' }), localEngine.settings().screen.key)))),
  as: async login => { localLogin = login; return localState(); },
  async act(x) {
    if (x.action === 'export') return localEngine.setup();
    const reply = localEngine.act(localEngine.person(localLogin), JSON.parse(JSON.stringify(x)));
    if (reply.added) reply.codes = reply.added.map(login => ({ login, name: localEngine.person(login).name, code: 'only-in-the-real-one' }));
    return ['comments', 'track'].includes(x.action) ? { reply } : { reply, state: localState() };
  },
  async upload(file) {
    const image = /^image\\/(png|jpeg|gif|webp)$/.test(file.type);
    const id = localEngine.addFile(localEngine.person(localLogin), { name: file.name, type: file.type, size: file.size, image });
    localFiles.set(id, URL.createObjectURL(file));
    return { id, name: file.name, image };
  },
};`;
const script = [plain('catalog.js'), plain('engine.js'), plain('sample.js'), bridge, ...['icons.js', 'ui.js', 'views.js', 'setup.js', 'screen.js', 'app.js'].map(plain)].join('\n\n').replaceAll('</script', '<\\/script');
const demo = `<!DOCTYPE html>
<!-- Written by scripts/build.mjs from public/. Change those files and run: npm run build -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Employee portal</title>
<meta name="claude:search" content="Try-out of a customizable employee portal, or company intranet, for a made-up company. Switch between employees and an administrator, read news, confirm policies, vote, book a room, and set up looks, sections and the break-room screen. Changes are gone after a reload.">
<style>
${read('public/style.css').trim()}
</style>
</head>
<body>
${/<div id="app">[\s\S]*(?=<\/body>)/.exec(read('public/index.html'))[0].trim()}
<script type="module">
${script}
</script>
</body>
</html>
`;

const say = t => {
  const does = [t.mode === 'requests' ? (t.anon ? 'Private, without a name, with a follow-up code' : 'Private between sender and handlers') : t.mode ? 'Fills itself' : (t.post === 'everyone' ? 'Everyone posts' : 'Editors post') + (t.approve ? ', an editor approves' : ''), layouts[t.layout], t.ack === 'always' ? 'Always asks for confirmation' : t.ack ? 'Can ask for confirmation' : '', t.review ? 'Checked every ' + t.review + ' months' : ''].filter(Boolean).join('. ');
  return '| **' + t.name + '** | ' + t.what + ' | ' + t.why + ' | ' + t.tip + ' | ' + does + '. |';
};
const content = `# What belongs in an employee portal

<!-- Written by scripts/build.mjs from public/catalog.js. Change that file and run: npm run build -->

This is the result of the research behind the portal: ${types.length} kinds of content in ${groups.length} groups. Every one is a section you can switch on. Nobody needs all of them. Start with a template and add a section when somebody asks for it twice.

## What the research said

| Finding | What the portal does with it |
| --- | --- |
| The common core is news, a directory, policies, forms, benefits, self-service, onboarding, training, recognition, surveys, events and search. ([Smartsheet](https://www.smartsheet.com/human-resources-portal), [Workvivo](https://www.workvivo.com/blog/intranet-features/)) | All of it is here, and search covers everything a person may see. |
| Good intranets let people finish a task instead of only reading about it. ([Step Two, 2026 awards](https://www.steptwo.com.au/papers/six-highlights-intranet-digital-workplace-awards-2026/), [Nielsen Norman Group, 2023](https://www.nngroup.com/articles/intranet-trends/)) | “Things that need you” opens the home page. People confirm, vote, sign up, reserve and request in place. |
| Frontline staff often have no work e-mail and no desk. They need sign-in without e-mail, phones, shared screens and proof that a message was read. ([MangoApps](https://www.mangoapps.com/articles/intranet-features-that-reach-frontline-workers)) | Start codes on paper, a phone layout, the break-room screen, and confirmations by name. |
| Content goes stale without an owner and a date. ([Unily](https://unily.com/insights/blogs/maintaining-a-single-source-of-truth-intranet-with-content-review-lifecycles)) | Sections have owners and a review interval. Due entries land under **To handle**. |
| Online copies of US labor law posters usually add to the paper ones. They can replace them only where everyone works remotely, normally gets notices electronically and can always open them. ([Mercer on the Department of Labor guidance](https://www.mercer.com/en-us/insights/law-and-policy/dol-issues-guidance-on-electronic-posting-of-labor-law-notices/)) | **Required notices** says so where you set it up. This is not legal advice. |

Vendors wrote several of these pages, so treat their lists as a view of the market. The ideas below that go further, such as Life moments, Days since, Time capsule and the day line, are this project’s own.

## What should stay out

Keep pay stubs, bank details, social security numbers, medical details, passwords and alarm codes in the systems made for them, and link there. Incident records belong in Compliance & Safety, certificates in Continuing Education & Training, tasks in Workflow.

${groups.map(([id, name, note]) => '## ' + name + '\n\n' + note + '.\n\n| Section | What it is | Why have it | How to run it well | How it starts out |\n| --- | --- | --- | --- | --- |\n' + types.filter(t => t.group === id).map(say).join('\n')).join('\n\n')}

## Starting points

| Template | For | Sections switched on |
| --- | --- | --- |
${blueprints.map(b => '| **' + b.name + '** | ' + b.note + ' | ' + (b.on.length === types.length ? 'All ' + types.length : b.on.length + ': ' + b.on.map(id => types.find(t => t.id === id).name).join(', ')) + ' |').join('\n')}
`;
let stale = false;
for (const [file, text] of [['docs/demo.html', demo], ['docs/content.md', content]]) {
  if (!process.argv.includes('--check')) writeFileSync(new URL('../' + file, import.meta.url), text);
  else if (read(file) !== text) { stale = true; console.error(file + ' is out of date. Run: npm run build'); }
}
if (stale) process.exitCode = 1;
