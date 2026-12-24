// Explicitly installed on the publishing PC only. Never invoked by the web
// server, installation hooks, demo, or report reader.
import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync,
  renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { captureOutbox } from '../src/reader.mjs';
import ownership from '../docs/alignment/ownership.json' with { type: 'json' };

const stat = path => lstatSync(path, { throwIfNoEntry: false });
function directory(path, create = false) {
  if (create && !stat(path)) mkdirSync(path, { mode: 0o700 });
  if (!stat(path)?.isDirectory()) throw Error('Expected a directory, not a link.');
  return realpathSync(path);
}
function outside(a, b) {
  const rel = relative(a, b);
  return isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep);
}
function existing(path) {
  const info = stat(path);
  if (!info) return null;
  if (!info.isFile()) throw Error('Unexpected destination entry.');
  return readFileSync(path);
}
function put(path, body, previous) {
  if (body.equals(previous ?? Buffer.alloc(0))) return false;
  const temp = path + '.' + randomUUID() + '.partial';
  writeFileSync(temp, body, { flag: 'wx', mode: 0o600, flush: true });
  try {
    const current = existing(path);
    if (previous ? !previous.equals(current ?? Buffer.alloc(0)) : current)
      throw Error('Destination changed during publication.');
    renameSync(temp, path);
    if (!body.equals(existing(path))) throw Error('Readback failed.');
  } finally {
    if (stat(temp)) unlinkSync(temp);
  }
  return true;
}

function publish(root, target, site, module) {
  const { files, records } = captureOutbox(root, site, module);
  const folder = directory(join(target, module), true);
  const manifest = join(folder, 'manifest.json');
  const old = existing(manifest);
  const next = JSON.parse(files.get('manifest.json'));
  const expected = new Map(next.files.map(f => [f.name, f]));
  if (old) {
    const previous = JSON.parse(old);
    if (previous.site !== site || previous.module !== module || !Array.isArray(previous.files) ||
        previous.files.some(f => !expected.has(f.name) || expected.get(f.name).sha256 !== f.sha256))
      throw Error('Destination has a different history.');
  }
  // A failed earlier run may have copied some complete batches. Reuse only
  // exact matches, including when Drive already has a newer manifest.
  for (const name of readdirSync(folder)) {
    if (!name.endsWith('.jsonl')) continue;
    if (!expected.has(name) || !files.get(name).equals(existing(join(folder, name))))
      throw Error('Unexpected or conflicting batch.');
  }
  let written = 0;
  for (const [name, bytes] of files) {
    if (name === 'manifest.json') continue;
    const path = join(folder, name);
    const current = existing(path);
    if (current && !bytes.equals(current)) throw Error('Batch changed.');
    if (put(path, bytes, current)) written++;
  }
  if (put(manifest, files.get('manifest.json'), old)) written++;
  return { state: 'mirrored', records, batches: expected.size, written };
}

export function publishDrive(root, folder, site) {
  if (!isAbsolute(root) || !isAbsolute(folder) || !site) throw Error('Supply absolute paths and a site ID.');
  const source = directory(root), dest = directory(folder);
  if (!outside(source, dest) || !outside(dest, source)) throw Error('Separate the local site and Drive.');
  const target = directory(join(dest, 'outbox'), true);
  return Object.fromEntries(ownership.modules.map(module => {
    try { return [module, publish(root, target, site, module)]; }
    catch { return [module, { state: 'blocked' }]; }
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = publishDrive(...process.argv.slice(2));
    console.log(JSON.stringify(result));
    if (Object.values(result).some(r => r.state !== 'mirrored')) process.exitCode = 2;
  } catch {
    console.error('Drive export unavailable. Check the local site and mounted destination.');
    process.exitCode = 1;
  }
}
