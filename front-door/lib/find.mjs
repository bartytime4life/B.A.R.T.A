// Finds each app's program folder. Nothing is created, moved or changed.
import { existsSync, readFileSync } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';

export function places(env = process.env, demo = false, repository = resolve(import.meta.dirname, '..', '..')) {
  const chosen = setting('APPS', env);
  if (chosen) return chosen.split(delimiter).filter(Boolean).map(folder => resolve(folder));
  const installed = env.LOCALAPPDATA ? suite(join(env.LOCALAPPDATA, 'Programs', 'Business Suite')) : [];
  // Some apps keep records in their program folder, and apps/ gets rebuilt. So it is only used for sample data.
  return demo ? [join(repository, 'apps'), ...installed] : [...installed, resolve(repository, '..')];
}

// Setup keeps apps that were already somewhere else. The updater's list says where.
function suite(home) {
  let apps = {};
  try { apps = JSON.parse(readFileSync(join(home, 'Updates', 'installed.json'), 'utf8')).apps ?? {}; } catch { /* Not installed, or an update is being written. */ }
  return [...new Set([home, ...Object.values(apps).map(app => dirname(app.root))])];
}

export function find(app, parents) {
  for (const parent of parents) {
    for (const name of app.folders) {
      const folder = join(parent, name);
      if (existsSync(join(folder, app.entry))) return folder;
    }
  }
  return null;
}

// Accounting keeps its packages in its own Python environment.
export function python(folder, env = process.env) {
  return setting('PYTHON', env) ?? [join(folder, '.venv', 'Scripts', 'python.exe'), join(folder, '.venv', 'bin', 'python')].find(existsSync) ?? null;
}

// B.A.R.T.A used to be called Mainspring. Settings made then still work.
export function setting(name, env = process.env) {
  return env['BARTA_' + name] || env['MAINSPRING_' + name] || undefined;
}
