// The break-room screen: one idea per page, readable from across the room.
import { esc, rich, plain, day, clock, clocks, initials, number, dress, applyCss } from './ui.js';
import { icon } from './icons.js';
import { daysBetween, addDays } from './engine.js';

export function mountScreen(el, get, onClose, key) {
  let data, page = 0, timer, poll, stopped = false, offline = false, paused = false;
  const file = id => globalThis.PORTAL_LOCAL ? globalThis.PORTAL_LOCAL.fileUrl(id) : '/files/' + encodeURIComponent(id) + '?screen=' + encodeURIComponent(key);
  const fetchData = get ?? (async () => {
    const res = await fetch('/api/screen', { headers: { 'X-Screen-Key': key } }), out = await res.json();
    if (!res.ok) throw Object.assign(Error(out.error), { fatal: res.status === 403 });
    return out;
  });
  const name = login => data.people.find(p => p.login === login)?.name ?? '';
  const face = login => { const p = data.people.find(p => p.login === login); return p?.photo ? '<img class="face" src="' + esc(file(p.photo)) + '" alt="">' : '<span class="face" data-tone="1">' + esc(initials(p?.name)) + '</span>'; };
  const site = id => data.settings.sites.find(s => s.id === id)?.name ?? '';

  function pages() {
    const out = [], t = data.today;
    const urgent = s => Number(s.type === 'alerts');
    for (const s of [...data.sections].sort((a, b) => urgent(b) - urgent(a))) {
      let items = data.items.filter(i => i.section === s.id && !i.sealed);
      const head = '<p class="topic">' + icon(s.icon) + esc(s.name) + '</p>', add = (body, cls = '') => out.push({ s, html: '<article class="slide ' + cls + '">' + head + body + '</article>' });
      if (!items.length) continue;
      if (s.type === 'alerts') { for (const i of items) add('<h2>' + esc(i.data.title) + '</h2>' + rich(plain(i.data.body, 320)), i.data.level === 'Emergency' ? 'bad' : 'warn'); continue; }
      if (s.layout === 'stat') { add('<div class="figures">' + items.slice(0, 6).map(({ data: d }) => { const good = d.target === undefined || (d.better === 'Lower' ? d.value <= d.target : d.value >= d.target); return '<div class="' + (good ? 'good' : 'short') + '"><b>' + esc(number(d.value)) + '<small>' + esc(d.unit ?? '') + '</small></b><span>' + esc(d.title) + '</span>' + (d.target !== undefined ? '<small>' + (good ? 'On target, ' : 'Target ') + esc(number(d.target)) + '</small>' : '') + '</div>'; }).join('') + '</div>'); continue; }
      if (s.layout === 'counter') { for (const { data: d } of items.slice(0, 3)) add('<p class="huge">' + Math.max(0, daysBetween(d.date, t)) + '</p><h2>days since ' + esc(d.title.replace(/^days (since|without)\s*/i, '')) + '</h2>' + (d.best ? '<p>Best run ' + esc(number(d.best)) + ' days</p>' : ''), 'center'); continue; }
      if (s.layout === 'dates') {
        items = items.filter(i => !i.data.date || (i.data.date >= t && (s.type !== 'menu' || i.data.date === t))).sort((a, b) => ((a.data.date ?? '') + (a.data.time ?? '')).localeCompare((b.data.date ?? '') + (b.data.time ?? ''))).slice(0, 5);
        if (items.length) add('<ul class="agenda">' + items.map(({ data: d, joined }) => '<li><time>' + (d.date === t ? 'Today' : d.date === addDays(t, 1) ? 'Tomorrow' : esc(day(d.date))) + '</time><div><b>' + esc(d.title) + '</b><span>' + [clocks(d.time, d.end), d.place, d.price, d.note, d.places && joined !== undefined ? (d.places - joined === 1 ? '1 place left' : Math.max(0, d.places - joined) + ' places left') : ''].filter(Boolean).map(esc).join(' · ') + '</span></div></li>').join('') + '</ul>');
        continue;
      }
      if (s.type === 'status') { add('<div class="states">' + items.slice(0, 8).map(({ data: d }) => '<div class="' + ({ Open: 'good', Closed: 'shut' }[d.state] ?? 'short') + '"><b>' + esc(site(d.site) || d.title) + '</b><span>' + esc(d.state) + '</span>' + (d.note ? '<small>' + esc(d.note) + '</small>' : '') + '</div>').join('') + '</div>'); continue; }
      items = items.sort((a, b) => b.pin - a.pin || (a.at < b.at ? 1 : -1));
      if (['cards', 'gallery'].includes(s.layout)) for (const i of items.slice(0, 3)) {
        const d = i.data;
        add((d.image ? '<img class="shot" src="' + esc(file(d.image)) + '" alt="">' : '') + '<div class="words">' + (d.who ? '<p class="who">' + face(d.who) + esc(name(d.who)) + (d.value ? '<small>' + esc(d.value) + '</small>' : '') + '</p>' : '') + '<h2>' + esc(d.title) + '</h2>' + (d.options ? '<ol class="choices">' + d.options.slice(0, 6).map(o => '<li>' + esc(o) + '</li>').join('') + '</ol><p>Vote in the portal.</p>' : '<p>' + esc(plain(d.body, 260)) + '</p>') + (s.type === 'kudos' && i.by ? '<p class="from">From ' + esc(name(i.by)) + '</p>' : '') + '</div>', d.image ? 'split' : '');
      }
      else add('<ul class="agenda">' + items.slice(0, 5).map(({ data: d }) => '<li><div><b>' + esc(d.title) + '</b><span>' + esc(plain(d.body ?? d.note, 110)) + '</span></div></li>').join('') + '</ul>');
    }
    return out.length ? out : [{ s: { name: 'Welcome' }, html: '<article class="slide center"><h2>Welcome to ' + esc(data.settings.company) + '</h2><p>Nothing is marked for the screen today.</p></article>' }];
  }
  function draw() {
    if (stopped || !data) return;
    const set = data.settings, all = pages();
    page = (page + all.length) % all.length;
    dress(el, { ...set, tone: 'light' }, 'light');
    el.className = 'tv';
    el.innerHTML = '<header><b>' + (set.logo ? '<img src="' + esc(file(set.logo)) + '" alt="">' : '') + esc(set.company) + '</b><span>' + esc(day(data.today, { weekday: 'long', month: 'long' })) + (set.screen.clock ? '<time>' + esc(clock(new Date().toTimeString().slice(0, 5))) + '</time>' : '') + '</span></header>' + all[page].html +
      '<footer><p>' + (offline ? 'No connection. Showing the last news received.' : esc(set.screen.message)) + '</p><div class="dots" aria-hidden="true">' + all.map((_, n) => '<i class="' + (n === page ? 'on' : '') + '"></i>').join('') + '</div>' + (onClose ? '<div class="tools"><button type="button" data-screen="-1" aria-label="Previous page">‹</button><button type="button" data-screen="pause">' + (paused ? 'Play' : 'Pause') + '</button><button type="button" data-screen="1" aria-label="Next page">›</button><button type="button" data-screen="close">Close</button></div>' : '') + '</footer>';
    applyCss(el);
  }
  const step = () => { clearTimeout(timer); timer = setTimeout(() => { if (!paused) page++; draw(); step(); }, (data?.settings.screen.seconds ?? 12) * 1000); };
  const refresh = async () => {
    try { data = await fetchData(); offline = false; }
    catch (e) {
      if (e.fatal || !data) { data = e.fatal ? null : data; el.className = 'tv'; el.innerHTML = '<article class="slide center"><h2>' + esc(e.message || 'The portal does not answer.') + '</h2></article>'; return; }
      offline = true;
    }
  };
  const click = e => {
    const v = e.target.closest('[data-screen]')?.dataset.screen;
    if (!v) return;
    if (v === 'close') return onClose();
    if (v === 'pause') paused = !paused; else page += Number(v);
    draw(); step();
  };
  const keys = e => { if (e.key === 'ArrowRight') { page++; draw(); step(); } else if (e.key === 'ArrowLeft') { page--; draw(); step(); } else if (e.key === 'Escape') onClose?.(); };
  el.addEventListener('click', click);
  document.addEventListener('keydown', keys);
  refresh().then(() => { draw(); step(); });
  poll = setInterval(refresh, 60e3);
  return () => { stopped = true; clearTimeout(timer); clearInterval(poll); el.removeEventListener('click', click); document.removeEventListener('keydown', keys); el.className = ''; el.removeAttribute('style'); };
}
