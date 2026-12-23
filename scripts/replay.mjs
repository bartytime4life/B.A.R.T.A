// Rehydrate only the four producers' synthetic outboxes. Each fixture starts
// with a compact manifest, then unmodified JSONL in manifest order. Never
// re-sign a batch: the original hashes must still verify after checkout.
import { hash } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

function capture(module, scenario, spec) {
  const source = new URL('../test/fixtures/' + scenario + '/' + module + '.txt', import.meta.url);
  const [header, ...lines] = readFileSync(source, 'utf8').replaceAll('\r\n', '\n').split('\n');
  const manifest = JSON.parse(header);
  if (manifest.site !== 'prairie-test' || manifest.spec !== spec || manifest.module !== module || !Array.isArray(manifest.files)) {
    throw Error('Unexpected replay manifest for ' + module);
  }
  // Match the Python and Node writers' original whitespace on disk.
  const metadata = module === 'ledger' ? JSON.stringify(manifest, null, 1) : header + '\n';
  const files = new Map([['manifest.json', metadata]]);
  let offset = 0;
  for (const { name, records, bytes, sha256 } of manifest.files) {
    if (typeof name !== 'string' || !name.startsWith(module + '.') ||
        !/^[a-z]+\.[a-z]+(?:_[a-z]+)*\.\d{6}\.jsonl$/.test(name) || files.has(name) ||
        !Number.isSafeInteger(records) || records < 1 || offset + records >= lines.length) {
      throw Error('Invalid replay entry for ' + module);
    }
    const body = lines.slice(offset, offset + records).join('\n') + '\n';
    if (Buffer.byteLength(body) !== bytes || hash('sha256', body) !== sha256) {
      throw Error('Replay batch differs from producer manifest for ' + name);
    }
    files.set(name, body);
    offset += records;
  }
  if (offset !== lines.length - 1 || lines[offset] !== '') throw Error('Unexpected rows for ' + module);
  return [module, files];
}

export function writeReplay(root, scenario = 'prairie-test') {
  if (!['prairie-test','returns','payments'].includes(scenario)) throw Error('Unknown replay scenario.');
  const spec = scenario === 'prairie-test' ? '0.2.2' : '0.2.3';
  if (!isAbsolute(root)) throw Error('Use an absolute temporary directory.');
  const folder = lstatSync(root, { throwIfNoEntry: false });
  if (folder && (!folder.isDirectory() || readdirSync(root).length)) {
    throw Error('Use an empty temporary directory.');
  }
  const site = readFileSync(new URL('../docs/alignment/site.example.json', import.meta.url), 'utf8')
    .replaceAll('\r\n', '\n').replace(/"spec": "0\.2\.\d+"/, '"spec": "' + spec + '"');
  if (JSON.parse(site).site !== 'prairie-test') throw Error('Unexpected site for replay.');
  const feeds = ['desk', 'purchasing', 'shipping', 'ledger'].map(m => capture(m, scenario, spec));
  const write = (file, data) => writeFileSync(file, data, { flag: 'wx', mode: 0o600 });
  if (!folder) mkdirSync(root, { mode: 0o700 });
  write(join(root, 'site.json'), site);
  mkdirSync(join(root, 'outbox'), { mode: 0o700 });
  for (const [module, files] of feeds) {
    const dir = join(root, 'outbox', module);
    mkdirSync(dir, { mode: 0o700 });
    for (const [name, body] of files) write(join(dir, name), body);
  }
  return root;
}
