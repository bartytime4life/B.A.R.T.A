// Browser journal plus authenticated Central drafts. Never replay a submission.
(() => {
  'use strict';
  const prefix = 'suite-drafts-v1:';
  let db, current;
  function warning() {
    if (document.getElementById('suite-storage-warning')) return;
    const box = document.createElement('p');
    box.id = 'suite-storage-warning';
    box.setAttribute('role','alert');
    box.textContent = 'Draft storage unavailable or full. Keep this tab open and save your work.';
    (document.querySelector('dialog[open]') || document.body).prepend(box);
  }
  const opened = new Promise(resolve => {
    try {
      const request = indexedDB.open('suite-local-drafts', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('drafts');
      request.onsuccess = () => { db = request.result; resolve(); };
      request.onerror = request.onblocked = () => { warning(); resolve(); };
    } catch { warning(); resolve(); }
  });

  // A synchronous journal covers reloads before the strict transaction commits.
  function write(key, entry) {
    const raw = JSON.stringify(entry);
    try { localStorage.setItem(key, raw); } catch { warning(); }
    try {
      if (!db) return;
      const tx = db.transaction('drafts', 'readwrite', {durability:'strict'});
      const store = tx.objectStore('drafts');
      store.put(entry, key);
      tx.onabort = warning;
      tx.oncomplete = () => {
        try { if (localStorage.getItem(key) === raw) localStorage.removeItem(key); }
        catch { warning(); }
      };
    } catch { warning(); }
  }

  async function read(scope) {
    await opened;
    const entries = new Map();
    if (db) await new Promise(resolve => {
      const tx = db.transaction('drafts');
      const req = tx.objectStore('drafts').openCursor(IDBKeyRange.bound(scope, scope + '\uffff'));
      req.onsuccess = () => {
        const row = req.result;
        if (row) { entries.set(row.key, row.value); row.continue(); }
      };
      tx.oncomplete = resolve;
      tx.onabort = () => { warning(); resolve(); };
    });
    try {
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(scope)) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const pending = JSON.parse(raw);
        if (pending.time >= (entries.get(key)?.time || 0)) {
          entries.set(key, pending);
          write(key, pending);
        }
      }
    } catch { warning(); }
    return entries;
  }

  async function exchange(state, body = {}, closing = false) {
    const url = '/api/suite-drafts';
    const payload = JSON.stringify({owner:state.owner, ...body});
    const reply = await fetch(url, {
      method:'POST', cache:'no-store', credentials:'same-origin', redirect:'error',
      headers:{'Content-Type':'application/json','X-Suite-Drafts':'1'}, body:payload,
      signal:AbortSignal.timeout(6500), keepalive:closing && new Blob([payload]).size < 60000
    });
    if (!reply.ok) throw Error('Draft backup unavailable');
    return reply.json();
  }
  function notice(state, text) {
    if (state !== current) return;
    if (!text) { state.message?.remove(); return; }
    const message = state.message ||= document.createElement('p');
    message.setAttribute('role','status');
    message.textContent = text;
    if (!message.isConnected) (document.querySelector('dialog[open]') || document.body).prepend(message);
  }
  async function flush(state, closing = false) {
    clearTimeout(state.timer);
    state.timer = null;
    if ((!closing && state.sending) || !state.pending.size) return;
    state.sending = true;
    let delay = 400;
    try {
      for (const [slot,entry] of [...state.pending]) {
        const result = await exchange(state,{slot,entry},closing);
        if (result.status.startsWith('Google Drive unavailable')) {
          notice(state,'Draft backed up locally. Retrying Google Drive.');
          delay = 60000;
          continue;
        }
        if (state.pending.get(slot) === entry) state.pending.delete(slot);
        notice(state,'');
      }
    } catch {
      notice(state,'Central draft backup unavailable. Keeping this browser copy and retrying.');
      delay = 15000;
    } finally {
      state.sending = false;
      if (state === current && state.pending.size && !closing)
        state.timer = setTimeout(()=>flush(state),delay);
    }
  }
  function save(state, key, entry) {
    entry.time = state.time = Math.max(Date.now(), (state.time || 0)+1);
    write(key, entry);
    state.pending.set(key.slice(state.scope.length),entry);
    if (!state.timer && !state.sending) state.timer = setTimeout(()=>flush(state),350);
    if (entry.deleted) flush(state);
  }
  async function reconcile(state) {
    const entries = await read(state.scope);
    let remote = {};
    try {
      const result = await exchange(state);
      remote = result.entries;
      if (result.status.startsWith('Google Drive unavailable'))
        notice(state,'Google Drive is unavailable. Using local drafts.');
    } catch { notice(state,'Central drafts unavailable. Using browser copies.'); }
    if (state !== current) return [];
    for (const [slot,entry] of Object.entries(remote)) {
      const key = state.scope + slot;
      if (!state.pending.has(slot) && entry.time > (entries.get(key)?.time || 0)) {
        write(key,entry);
        entries.set(key,entry);
      }
    }
    for (const [key,entry] of entries) {
      const slot = key.slice(state.scope.length);
      if (!state.pending.has(slot) && entry.time > (remote[slot]?.time || 0)) state.pending.set(slot,entry);
    }
    flush(state);
    for (const entry of entries.values()) state.time = Math.max(state.time||0,entry.time);
    return [...entries].filter(([,entry])=>!entry.deleted).sort((a,b)=>b[1].time-a[1].time);
  }

  // A tab owns a record slot until navigation, discard or sign-out.
  async function claim(key, state) {
    if (state.locked===key || !navigator.locks) return current === state;
    return new Promise((resolve, reject) => {
      navigator.locks.request(key, {ifAvailable:true}, lock => {
        if (!lock || current !== state) return resolve(false);
        return new Promise(done => {
          state.release?.();
          state.locked = key;
          state.release = () => { state.locked = null; done(); };
          resolve(true);
        });
      }).catch(reject);
    });
  }
  function safe(node) {
    if (!node.matches('textarea,select,input') || node.disabled || node.closest('[data-suite-recovery]') ||
        /^(password|hidden|file|button|submit|reset|image)$/.test(node.type)) return false;
    const names = [node.name,node.id,node.autocomplete,node.placeholder,node.getAttribute('aria-label'),
      node.labels?.[0]?.firstChild?.textContent].join(' ');
    return !/pass(word|phrase|code)|secret|token|one.time|api.?key|credential|cc-|card number|cvv|auth.?code|recovery code|private key|access key|username|routing number|bank account number/i.test(names);
  }
  function fields(root) {
    return [...root.querySelectorAll('input,textarea,select')].filter(safe);
  }
  function identity(node) {
    return [node.form?.id,node.name,node.id,node.type,node.getAttribute('aria-label'),
      /^(radio|checkbox)$/.test(node.type) ? node.value : ''].join('|');
  }
  function value(node) {
    if (node.multiple && node.options) return [...node.selectedOptions].map(o => o.value);
    return /^(radio|checkbox)$/.test(node.type) ? node.checked : node.value;
  }
  const actions = new Set(['asset','move','reading','job','part','receive','issue','update','prepare']);
  function context(form, state) {
    if (!form || !actions.has(form.dataset.action)) return;
    const record = form.querySelector('input[type=hidden]')?.value || '';
    return {page:location.hash, action:form.dataset.action, record, rev:state.rev};
  }
  function matches(a,b) {
    return a && b && a.page===b.page && a.action===b.action && a.record===b.record;
  }
  function label(entry) {
    const c = entry.context;
    return [c.action,c.record,new Date(entry.time).toLocaleString()].filter(Boolean).join(' · ');
  }
  function menu(state) {
    state.select.replaceChildren(new Option('Drafts ('+state.entries.size+')',''));
    for (const [key,entry] of state.entries) state.select.add(new Option(label(entry),key));
    state.bar.hidden = !state.entries.size;
    state.remove.hidden = !state.key;
    if (state.key) state.remove.textContent = 'Discard '+state.entries.get(state.key).context.action+' draft';
  }
  function select(state,key) {
    state.key = key;
    try { sessionStorage.setItem(state.scope,key||''); } catch { warning(); }
  }
  function capture(target) {
    const state = current;
    if (!state || !safe(target)) return;
    const form = target.form;
    const c = context(form,state);
    if (!c) return;
    state.edited = true;
    if (state.form !== form) {
      const key = state.forms.get(form) || state.scope + Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
      state.release?.();
      select(state,key);
      state.forms.set(form,key);
      state.form = form;
      state.copy.hidden = true;
      claim(key,state).catch(warning);
    }
    const nodes = fields(form);
    const items = nodes.map(node=>({id:identity(node),label:node.name,value:value(node)}));
    const entry = {context:c, items, focus:nodes.indexOf(target)};
    save(state,state.key,entry);
    state.entries.set(state.key,entry);
    menu(state);
  }
  function discard(form) {
    const state = current;
    const key = form ? state?.forms.get(form) : state?.key;
    if (!key) return;
    save(state,key,{deleted:true});
    state.entries.delete(key);
    if (form || state.form) state.forms.delete(form || state.form);
    if (state.key!==key) return menu(state);
    state.release?.();
    state.form = null;
    state.copy.hidden = true;
    select(state,null);
    menu(state);
  }
  async function open(state,key) {
    const entry = state.entries.get(key);
    if (!entry || !await claim(key,state) || current!==state) return false;
    select(state,key);
    state.form = null;
    const c = entry.context;
    const fallback = () => {
      state.copy.value = 'The record or form changed. Review and copy these values manually.\n' +
        entry.items.map(i=>i.label+' = '+i.value).join('\n');
      state.copy.hidden = false;
      menu(state);
      return true;
    };
    if (c.rev!==state.rev || !/^#(orders|new|assets|parts|(job|asset)\/[A-Z0-9_-]+)$/.test(c.page))
      return fallback();
    window.history.replaceState(null,'',c.page);
    state.render();
    const form = [...document.forms].find(f=>matches(context(f,state),c));
    if (!form) return fallback();
    const nodes = fields(form);
    if (nodes.length!==entry.items.length || nodes.some((node,i)=>{
      const item = entry.items[i];
      return item.id!==identity(node) || typeof item.value!=='string' ||
        (node.options && ![...node.options].some(o=>o.value===item.value));
    })) return fallback();
    nodes.forEach((node,i)=>node.value=entry.items[i].value);
    state.copy.hidden = true;
    state.forms.set(form,key);
    state.form = form;
    const details = form.closest('details');
    if (details) details.open = true;
    nodes[entry.focus]?.focus();
    menu(state);
    return true;
  }
  function stop() {
    if (current) flush(current,true);
    current?.release?.();
    current?.message?.remove();
    current?.bar.remove();
    current = null;
  }
  async function start(owner,rev,render) {
    const scope = prefix + JSON.stringify(owner) + ':';
    if (current?.scope===scope) {
      current.rev = rev;
      return;
    }
    stop();
    const bar = document.createElement('aside');
    bar.id='drafts';
    bar.hidden=true;
    const select = document.createElement('select');
    select.setAttribute('aria-label','Recover draft');
    const remove = document.createElement('button');
    remove.textContent='Discard draft';
    const copy = document.createElement('textarea');
    copy.readOnly = copy.hidden = true;
    copy.rows=6;
    bar.append(select,remove,copy);
    document.querySelector('header').after(bar);
    const state = current = {scope,owner,rev,render,bar,select,remove,copy,forms:new WeakMap(),entries:new Map(),pending:new Map()};
    remove.onclick = ()=>{
      if (!confirm('Discard the selected draft?')) return;
      const form = state.form;
      discard();
      form?.reset();
    };
    select.onchange = async ()=>{
      if (select.value && !await open(state,select.value)) notice(state,'That draft is open in another tab.');
      select.value='';
    };
    try {
      const entries = await reconcile(state);
      if (current!==state) return;
      let previous;
      try { previous=sessionStorage.getItem(scope); } catch { warning(); }
      for (const [key,entry] of entries) {
        if (actions.has(entry.context?.action) && Array.isArray(entry.items) &&
            entry.items.every(i=>typeof i?.label==='string' && typeof i.value==='string') &&
            !state.entries.has(key)) state.entries.set(key,entry);
      }
      menu(state);
      if (previous) entries.sort(([a],[b])=>Number(b===previous)-Number(a===previous));
      for (const [key,entry] of entries) {
        if (state.edited || state!==current) break;
        if (location.hash && location.hash!=='#home' && location.hash!==entry.context?.page) continue;
        if (await open(state,key)) break;
      }
    } catch { warning(); }
  }
  for (const name of ['input','change']) document.addEventListener(name, e => {
    try { capture(e.target); } catch { warning(); }
  });
  window.addEventListener('pagehide', e => { if (!e.persisted) stop(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && current) flush(current,true); });
  window.addEventListener('online', () => { if (current) flush(current); });
  window.suiteDrafts = {start, stop, discard};
})();
