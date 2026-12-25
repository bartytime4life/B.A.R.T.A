// Keeps one task in the suite's Workflow app for each request that waits for an answer, closes it when the
// request is settled, and reads back the open tasks of people an administrator linked.
// A task names the section and a short number, never a person or what they wrote.
import { randomUUID } from 'node:crypto';

export function configuration(env) {
  const { WF_URL: url, WF_LOGIN: login, WF_PASSWORD: password, WF_SITE: site, WF_DUTY: duty = 'site_admin' } = env;
  if (!url && !login && !password && !site) return null;
  if (!url || !login || !password || !site) throw Error('Set WF_URL, WF_LOGIN, WF_PASSWORD and WF_SITE together.');
  const to = new URL(url);
  if (to.origin !== url || !(to.protocol === 'https:' || (to.hostname === '127.0.0.1' && to.protocol === 'http:')))
    throw Error('Use an HTTPS Workflow origin or http://127.0.0.1:4370, without a slash at the end.');
  return { url, login: login.toLowerCase(), password, site, duty };
}

class Refused extends Error {
  constructor(path, status) { super('Workflow ' + path + ' returned ' + status); this.status = status; }
}

export function workflow(store, engine, config) {
  if (!config) return { sync: async () => {}, busy: () => false, summary: () => ({ enabled: false }), tasksOf: () => null, stop: async () => {} };
  const { url, site, login, password, duty } = config, { tables } = store;
  let cookie = '', running = null, again = false, issue = '', last = 0, board = [];

  async function call(path, body) {
    const res = await fetch(url + '/api/' + path, {
      method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(10e3),
      headers: { Origin: url, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body && JSON.stringify(body),
    });
    if (res.status === 401) cookie = '';
    if (!res.ok) { await res.body?.cancel(); throw new Refused(path, res.status); }
    if (path === 'login') cookie = res.headers.get('set-cookie')?.split(';')[0] ?? '';
    return res.json();
  }
  async function readBoard() {
    const signedIn = !!cookie;
    if (!signedIn) await call('login', { login, password });
    let state;
    try { state = await call('state'); }
    catch (e) {
      if (!signedIn || e.status !== 401) throw e;
      await call('login', { login, password }); // Workflow restarted and forgot the session.
      state = await call('state');
    }
    if (state.demo || state.site?.site !== site) throw Error('Workflow has a different site');
    if (!Object.hasOwn(state.duties ?? {}, duty)) throw Error('Workflow has no duty called ' + duty);
    return state;
  }

  const save = row => store.write(() => tables.put('handoff', row.id, row));
  const drop = row => store.write(() => tables.del('handoff', row.id));
  /** Writes down which tasks are missing, and returns the ones to make or close. */
  function plan() {
    const wanted = new Map(engine.openRequests().map(r => [r.id, r]));
    const known = new Set(tables.all('handoff').map(h => h.item));
    for (const r of wanted.values()) if (!known.has(r.id)) {
      const id = randomUUID();
      // Workflow refuses a repeated request with other words, so the words are kept as first sent.
      save({ id, item: r.id, task: 0, tried: false, words: {
        title: ('Employee Portal: ' + r.section).slice(0, 112) + ' ' + r.id.slice(0, 6), duty,
        detail: 'Open the Employee Portal, choose To handle and answer it there. Names and details stay in the portal. This task closes by itself.' } });
    }
    return tables.all('handoff').map(row => ({ row, close: !wanted.has(row.item) })).filter(j => j.close || !j.row.task);
  }
  async function deliver() {
    const jobs = plan(), linked = engine.linkedToWorkflow();
    if (!jobs.length && !linked && last && !issue) return;
    // An account or site that differs from the first one would make every open task a second time.
    const pinned = tables.get('meta', 'workflow');
    if (pinned && (pinned.site !== site || pinned.login !== login)) throw Error('Workflow was connected with site ' + pinned.site + ' and account ' + pinned.login + '. Use those again');
    const state = await readBoard();
    if (!pinned) store.write(() => tables.put('meta', 'workflow', { site, login }));
    let refused = '';
    for (const { row, close } of jobs) {
      if (close && !row.tried) { drop(row); continue; }
      try {
        if (!row.tried) { row.tried = true; save(row); }
        let task = await call('tasks', { action: 'create', request: row.id, ...row.words });
        if (!Number.isSafeInteger(task.id) || task.id < 1) throw Error('Workflow did not confirm the task');
        if (row.task !== task.id) { row.task = task.id; save(row); }
        if (!close) continue;
        if (task.state === 'open') {
          if (state.user?.role === 'member' && state.tasks.find(t => t.id === task.id)?.assignee !== login) task = await call('tasks', { action: 'take', id: task.id, version: task.version });
          task = await call('tasks', { action: 'close', id: task.id, version: task.version, note: 'Answered in the Employee Portal' });
        }
        drop(row);
      } catch (e) {
        // One task that a colleague holds must not keep the others waiting.
        if (![403, 409].includes(e.status)) throw e;
        refused = close ? 'Workflow task #' + row.task + ' belongs to a colleague. Ask them to close or release it' : e.message;
      }
    }
    board = (state.tasks ?? []).filter(t => t.state === 'open' && t.assignee).map(t => ({ id: t.id, title: String(t.title), due: t.due || '', who: t.assignee }));
    last = Date.now();
    issue = refused;
  }
  function sync() {
    if (running) { again = true; return running; }
    return running = (async () => { do { again = false; await deliver(); } while (again); })()
      .catch(e => { issue = /^Workflow /.test(e.message) ? e.message : 'Workflow does not answer'; })
      .finally(() => { running = null; });
  }
  return {
    sync, busy: () => !!running,
    summary: () => ({ enabled: true, url, duty, issue, last: last ? new Date(last).toISOString() : '', open: tables.all('handoff').filter(h => h.task).length, waiting: tables.all('handoff').filter(h => !h.task).length }),
    /** Null when the list is unknown or old, so nobody reads silence as “nothing to do”. */
    tasksOf: who => Date.now() - last > 10 * 60e3 ? null : board.filter(t => t.who === who).map(({ who: _, ...t }) => t).sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || a.id - b.id),
    async stop() { await running; if (cookie) await call('logout', {}).catch(() => {}); },
  };
}
