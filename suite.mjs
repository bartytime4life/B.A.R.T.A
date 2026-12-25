// What the portal shares with the Business Suite: a restart after an update, and the daily backup.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import watch from './suite-restart.cjs';
import requestStartupBackup from './central-backup.cjs';

export const name = 'Employee Portal';
/** The suite's updater lists the apps it installed. Any other copy looks after itself. */
export function inSuite(folder, env = process.env) {
  try {
    const state = JSON.parse(readFileSync(join(env.LOCALAPPDATA, 'Programs', 'Business Suite', 'Updates', 'installed.json'), 'utf8'));
    return resolve(state.apps[name].root).toLowerCase() === resolve(folder).toLowerCase();
  } catch { return false; }
}
/** On its own, the portal never sets up unencrypted copies of staff records without being asked. */
export function joinSuite(server, options) {
  watch(name, options)(server);
  if (inSuite(import.meta.dirname)) server.once('listening', requestStartupBackup);
}
