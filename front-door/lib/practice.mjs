// Empty copies of Accounting and Purchasing Manager, to try an import in before the real one.
// Each keeps its records in a temporary folder that is gone when it stops, and never sees the settings of the real apps.
import { catalog } from './catalog.mjs';
import { Supervisor } from './supervisor.mjs';

const modes = {
  purchasing: { args: ['demo.mjs', '--practice'], port: 4322, portSetting: 'DEMO_PORT' },
  accounting: { args: ['tools/demo.py', '--practice', '--no-browser'], port: 8771, path: '/demo' },
};
export const practiceApps = catalog.filter(app => modes[app.id]).map(app => ({ ...app, sample: modes[app.id] }));
export const practice = ({ env, parents, ...limits }) => new Supervisor({ demo: true, apps: practiceApps, env, parents, startLimit: limits.startLimit, stopLimit: limits.stopLimit });
