// Empty copies of the apps that take lists from other software, to try an import in before the real one.
// Each keeps its records in a temporary folder that is gone when it stops, and never sees the settings of the real apps.
// They are tied to B.A.R.T.A: if it ends in any way, so do they. The next practice then starts empty.
import { catalog } from './catalog.mjs';
import { Supervisor } from './supervisor.mjs';

const modes = {
  sales: { args: ['server.mjs', '--practice', '--tied'], port: 4363 },
  purchasing: { args: ['demo.mjs', '--practice', '--tied'], port: 4322, portSetting: 'DEMO_PORT' },
  accounting: { args: ['tools/demo.py', '--practice', '--tied', '--no-browser'], port: 8771, path: '/demo' },
  safety: { args: ['server.mjs', '--practice', '--tied'], port: 4413 },
  maintenance: { args: ['server.mjs', '--practice', '--tied'], port: 4391 },
};
export const practiceApps = catalog.filter(app => modes[app.id]).map(app => ({ ...app, sample: modes[app.id] }));
export const practice = ({ env, parents, ...limits }) => new Supervisor({ demo: true, apps: practiceApps, env, parents, startLimit: limits.startLimit, stopLimit: limits.stopLimit });
