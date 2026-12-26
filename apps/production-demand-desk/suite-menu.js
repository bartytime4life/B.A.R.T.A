// <suite-menu></suite-menu>: the button beside an app's name that lists every B.A.R.T.A app.
// Every app has the same copy. It keeps its own styles, so an app's styles don't reach it.
{
  const style = `
:host{display:inline-flex;flex:none;margin:-6px -6px -6px -9px;vertical-align:middle;font:400 15px/1.35 system-ui,"Segoe UI",sans-serif;letter-spacing:0;text-transform:none}
*{box-sizing:border-box}
[hidden]{display:none!important}
.open{display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:9px;background:none;color:inherit;cursor:pointer}
.open:hover,.open[aria-expanded=true]{background:rgb(127 160 160/.3)}
:focus-visible{outline:3px solid #2f9fd0;outline-offset:1px}
.panel{position:fixed;inset:auto;margin:0;padding:16px;width:min(600px,calc(100vw - 24px));max-height:min(640px,calc(100vh - 24px));overflow:auto;
  border:1px solid #cfdad8;border-radius:14px;background:#fff;color:#1b2f33;box-shadow:0 14px 44px #0b1f2438;text-align:left;white-space:normal}
h2{margin:0;font-size:17px;font-weight:650}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
.close{border:0;background:none;color:inherit;font:inherit;font-weight:600;min-height:44px;padding:10px;border-radius:8px;cursor:pointer}
.close:hover{background:#eef4f3}
ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
li:first-child{grid-column:1/-1;margin-bottom:6px}
li>*{display:block;min-height:56px;padding:9px 12px;border-radius:9px;color:inherit;text-decoration:none}
li:first-child>*{background:#eaf4f1}
a:hover{background:#e3efec}
b{display:block;font-weight:650;overflow-wrap:anywhere}
small{display:block;font-size:13px;color:#51666a}
i{font-style:normal;font-weight:600;color:#8a4a12}
.here{background:#f1f4f4}
.here i{color:#12634d}
p{margin:12px 2px 0;font-size:13px;color:#51666a}
@media(max-width:520px){ul{grid-template-columns:1fr}}
@media print{:host{display:none!important}}`;
  const make = (tag, text, name) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (name) node.className = name;
    return node;
  };

  class SuiteMenu extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      const root = this.attachShadow({ mode: 'open' }), sheet = new CSSStyleSheet();
      sheet.replaceSync(style);
      root.adoptedStyleSheets = [sheet];
      const button = make('button', '', 'open'), panel = make('div', '', 'panel');
      button.type = 'button';
      button.title = 'All apps';
      button.setAttribute('aria-label', 'All apps');
      button.setAttribute('aria-expanded', 'false');
      button.innerHTML = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="currentColor">' +
        [2, 8, 14].flatMap(y => [2, 8, 14].map(x => `<rect x="${x}" y="${y}" width="4" height="4" rx="1"/>`)).join('') + '</svg>';
      panel.popover = 'auto';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-label', 'All apps');
      button.popoverTargetElement = panel;
      const top = make('div', '', 'top'), close = make('button', 'Close', 'close');
      close.type = 'button';
      close.addEventListener('click', () => panel.hidePopover());
      top.append(make('h2', 'All apps'), close);
      this.list = make('ul');
      this.note = make('p', 'Looking for your apps…');
      this.note.setAttribute('role', 'status');
      panel.append(top, this.list, this.note);
      panel.addEventListener('toggle', event => {
        const shown = event.newState === 'open';
        button.setAttribute('aria-expanded', String(shown));
        if (!shown) return;
        const at = button.getBoundingClientRect();
        panel.style.left = Math.max(12, Math.min(at.left, innerWidth - panel.offsetWidth - 12)) + 'px';
        panel.style.top = Math.max(12, Math.min(at.bottom + 6, innerHeight - 300)) + 'px';
        panel.style.maxHeight = innerHeight - parseFloat(panel.style.top) - 12 + 'px';
        this.load();
      });
      // A key pressed here is for the menu, not a shortcut of the page behind it.
      panel.addEventListener('keydown', event => { if (event.key !== 'Escape') event.stopPropagation(); });
      // The other app opens in a new tab, so the menu shouldn't still be open on the way back.
      this.list.addEventListener('click', event => { if (event.target.closest('a')) panel.hidePopover(); });
      root.append(button, panel);
    }

    async load() {
      let apps, shared;
      try {
        const reply = await fetch('/api/suite-menu', { cache: 'no-store' });
        if (!reply.ok) throw Error();
        ({ apps, shared } = await reply.json());
      } catch {
        this.list.replaceChildren();
        this.note.textContent = 'The list of apps couldn’t be read. Check that this app is still running.';
        return;
      }
      const home = apps.find(app => app.id === 'barta');
      const canStart = home?.open && home.url;
      this.list.replaceChildren(...apps.map(app => {
        // A closed app can be started on the B.A.R.T.A page, so its row leads there.
        const url = app.here ? null : app.open !== false ? app.url : canStart && app.url ? home.url + '/#' + app.id : null;
        const row = make(url ? 'a' : 'div', '', app.here ? 'here' : '');
        if (url) { row.href = url; row.target = '_blank'; row.rel = 'noopener noreferrer'; }
        const about = make('small', app.about);
        const state = app.here ? 'You are here' : !app.url ? 'Its address setting needs a look' :
          app.open === false ? (url ? 'Closed. Start it in B.A.R.T.A' : 'Closed') : '';
        row.append(make('b', app.id === 'barta' ? 'B.A.R.T.A home' : app.name), about);
        if (state) { const line = make('small'); line.append(make('i', state)); row.append(line); }
        const item = make('li');
        item.append(row);
        return item;
      }));
      this.note.textContent = shared ? 'Private network · Links open in a new tab. Availability is not checked.' :
        'Each app opens in a new tab, so your work here stays open.' +
        (canStart ? '' : ' To start a closed app, open B.A.R.T.A from Start > Business Suite.');
    }
  }
  if (!customElements.get('suite-menu')) customElements.define('suite-menu', SuiteMenu);
}
