// Bring data in from other accounting software, from files or a one-time connection.
function createImportPanel({escapeText:esc,money,decimal,load,getBooks,openOpening}) {
  const dialog = document.querySelector('#importDialog')
  const find = selector => dialog.querySelector(selector)
  const online = !!document.documentElement.dataset.company
  const plural = (n,word) => `${n} ${word}${n === 1 ? '' : 's'}`
  const today = () => {
    const now = new Date()
    return new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
  }
  let turn = 0

  function frame(title,body) {
    dialog.innerHTML = `<div class="bar"><h2>${title}</h2><button type="button" id="closeImport" aria-label="Close">×</button></div>
      ${body}<p role="alert" id="importError"></p>`
    find('#closeImport').onclick = () => dialog.close()
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
    return ++turn
  }
  const fail = error => {
    const box = find('#importError')
    if (!box) return
    box.textContent = error instanceof TypeError ? 'No answer from Ledger. Check your connection and try again.' : error.message
    box.scrollIntoView({block:'nearest'})
  }
  async function ask(path,data) {
    const response = await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
    const answer = await response.json()
    if (!response.ok) throw Error(answer)
    return answer
  }
  async function busy(button,work) {
    button.disabled = true
    find('#importError').textContent = ''
    try { await work() } catch (error) { fail(error) } finally { button.disabled = false }
  }

  const ago = last => `${esc(last.source)}, ${dayLabel(last.made.slice(0,10))}: ${plural(last.contacts,'contact')}, ${plural(last.accounts,'account')}${last.opening ? ' and the opening balances' : ''}`

  function undo(last) {
    frame('Undo the last import',`<p>From ${ago(last)}.</p>
      <p>This removes what that import added and puts back the contact details it changed. Anything you have used or corrected since stays, and Ledger tells you what. If a payment or bank reconciliation already uses the opening balances, nothing is undone.</p>
      <form><footer><button type="button" id="keep">Keep it</button> <button class="primary">Undo this import</button></footer></form>`)
    find('#keep').onclick = () => dialog.close()
    find('form').onsubmit = event => {
      event.preventDefault()
      busy(event.target.querySelector('.primary'),async () => {
        const answer = await ask('import/undo',{id:last.id})
        await load()
        tell({undone:true,kept:answer.kept})
        frame('The import was undone',`<p>${answer.kept.length ? 'These were used or changed since, so they stay: '+answer.kept.map(esc).join(', ')+'.' : 'Everything it added is gone.'}</p>
          <footer><button type="button" class="primary" id="done">Done</button></footer>`)
        find('#done').onclick = () => dialog.close()
      })
    }
  }

  async function choose() {
    const last = getBooks()?.imported
    const mine = frame('Import from other software',`<p>Ledger brings in accounts, balances, customers, vendors, and unpaid invoices and bills. You check everything before it's saved. Nothing changes in the other software.</p>
      <div id="sources"></div><h3>From files</h3><p>This works with any accounting software that exports CSV files.</p>
      <button type="button" id="useFiles">Choose files</button>
      ${last ? `<h3>Last import</h3><p>From ${ago(last)}.</p><button type="button" id="undoImport">Undo it</button>` : ''}`)
    find('#useFiles').onclick = () => files()
    if (last) find('#undoImport').onclick = () => undo(last)
    if (!online) return
    try {
      const options = await ask('connect/options',{})
      if (mine !== turn) return
      find('#sources').innerHTML = `<h3>Choose your software</h3><div class="sources">${options.map(o => `<button type="button" data-source="${o.id}"><span>${esc(o.name)}</span>
        <small>${o.ready ? 'Connect' : 'Use files'}</small></button>`).join('')}</div>`
      find('#sources').onclick = event => {
        const button = event.target.closest('button'), option = button && options.find(o => o.id === button.dataset.source)
        if (option) option.ready ? connect(option) : files(option)
      }
    } catch (error) { if (mine === turn) fail(error) }
  }

  function connect(option) {
    const box = (name,label,hint,more='') => `<label>${esc(label)}<input name="${name}" required maxlength="300" autocomplete="off" placeholder="${esc(hint)}" ${more}></label>`
    frame('Connect '+esc(option.name),`<p>Ledger reads ${esc(option.name)} once, as of today (${today()}), then disconnects. It doesn't keep the access or change anything there.</p>
      <p>For balances on an earlier day, use files.</p>
      <form>${option.ask ? box('home',option.ask[0],option.ask[1]) : ''}${option.key ? box('key','API key','From your Odoo profile, under Security','type="password"') : ''}
      <footer><button type="button" id="filesInstead">Use files instead</button> <button class="primary">${option.key ? 'Read '+esc(option.name) : 'Continue to '+esc(option.name)}</button></footer></form>`)
    find('#filesInstead').onclick = () => files(option)
    find('form').onsubmit = event => {
      event.preventDefault()
      const form = event.target
      busy(form.querySelector('.primary'),async () => {
        const answer = await ask('connect/start',{provider:option.id,date:today(),home:form.home?.value ?? null,key:form.key?.value ?? null})
        if (answer.url) location.href = answer.url
        else await read(answer.id)
      })
    }
  }

  async function read(id,org=null) {
    const mine = frame('Reading your data','<p aria-live="polite">This can take a minute or two for a busy company. Keep this page open.</p>')
    try {
      const answer = await ask('connect/read',{id,org})
      if (mine !== turn || !dialog.open) return
      if (answer.choose) {
        frame('Which company?',`<p>Choose the one that matches <b>${esc(document.documentElement.dataset.company)}</b>.</p>
          <div class="sources">${answer.choose.map((c,i) => `<button type="button" data-org="${i}">${esc(c.name)}</button>`).join('')}</div>`)
        find('.sources').onclick = event => {
          const button = event.target.closest('button')
          if (button) read(answer.id,answer.choose[button.dataset.org].id)
        }
      } else review(answer)
    } catch (error) {
      if (mine !== turn) return
      frame('Nothing was imported',`<button type="button" id="again">Start again</button>`)
      find('#again').onclick = choose
      fail(error)
    }
  }

  function files(option) {
    const box = (name,label,hint) => `<label>${label}<input type="file" name="${name}" accept=".csv,text/csv"><small>${hint}</small></label>`
    frame('Import files',`${option ? `<p>In ${esc(option.name)}: ${esc(option.files)}.</p>` : ''}
      <p>Add any of these as CSV files. If you only have Excel files, open each one and use Save As → CSV. Run every report for the same day.</p>
      <form><div class="importFiles"><label>Reports are as of the end of<input type="date" name="date" required max="${today()}" value="${today()}"></label>
      <label>Dates look like<select name="order"><option value="MDY">12/31/2026 (month first)</option><option value="DMY">31/12/2026 (day first)</option></select></label>
      ${box('accounts','Trial balance','Account, Debit, Credit')}${box('invoices','Unpaid invoices','Customer, Number, Date, Due date, Open balance')}
      ${box('bills','Unpaid bills','Vendor, Number, Date, Due date, Open balance')}${box('customers','Customers','Name, Email, Phone, Address, Terms')}${box('vendors','Vendors','Name, Email, Phone, Address, Terms')}</div>
      <footer><button class="primary">Check files</button></footer></form>`)
    find('form').onsubmit = event => {
      event.preventDefault()
      const form = event.target
      busy(form.querySelector('.primary'),async () => {
        const sent = {}
        let size = 0
        for (const input of form.querySelectorAll('[type=file]')) {
          const file = input.files[0]
          if (!file) continue
          size += file.size
          if (size > 3e6) throw Error('Those files are too large. Use up to 3 MB in total.')
          const bytes = await file.arrayBuffer()
          // Excel on Windows often saves CSV in the older Windows encoding.
          try { sent[input.name] = new TextDecoder('utf-8',{fatal:true}).decode(bytes) }
          catch { sent[input.name] = new TextDecoder('windows-1252').decode(bytes) }
        }
        review(await ask('import/files',{files:sent,date:form.date.value,order:form.order.value}))
      })
    }
  }

  function review(found,after) {
    const books = getBooks(), accounts = found.accounts, control = {receivable:'the unpaid invoices',payable:'the unpaid bills'}
    const usable = books.accounts.filter(a => !['1100','2000','3900'].includes(a.code))
    const total = kind => found.documents.filter(d => d.kind === kind)
    const sum = list => money(list.reduce((n,d) => n+BigInt(d.cents),0n))
    const side = cents => {
      const n = BigInt(cents)
      return n < 0n ? money(-n)+' Cr' : n ? money(n)+' Dr' : money(0n)
    }
    const invoices = total('invoice'), bills = total('bill'), balances = !found.opened && (accounts.length || found.documents.length)
    frame('Check before importing',`<p>From <b>${esc(found.source)}</b>, as of ${dayLabel(found.date)}: ${plural(accounts.length,'account')},
      ${plural(invoices.length,'unpaid invoice')} (${sum(invoices)}), ${plural(bills.length,'unpaid bill')} (${sum(bills)}) and ${plural(found.contacts.length,'new contact')}.${found.known ? ` ${plural(found.known,'contact')} already saved.` : ''}</p>
      ${found.changed.length ? `<p>These changed in the other system since your last import, and will be updated here:</p><ul class="importNotes">${found.changed.map(c => `<li>${esc(c.name)}: ${
        Object.entries(c.now).map(([f,v]) => `${({email:'email',phone:'phone',address:'address',terms:'payment terms'})[f]} ${esc(shown(f,c.was[f]))} becomes ${esc(shown(f,v))}`).join(', ')}</li>`).join('')}</ul>` : ''}
      ${found.opened ? '<p><b>Opening balances are already entered</b>, so this adds only accounts and contacts. To replace the balances, undo them first under Opening balances.</p>' : ''}
      ${found.notes.length ? `<ul class="importNotes">${found.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
      <form>${accounts.length ? `<h3>Accounts</h3><p>Match each one to an account you already have, or add it.</p>` : ''}
      ${accounts.map((a,i) => a.role in control ? `<div class="importRow"><span>${esc(a.name)}</span><span>${side(a.cents)}</span><span>Comes from ${control[a.role]}</span></div>`
        : `<div class="importRow" data-i="${i}"><span>${esc(a.name)}</span><span>${side(a.cents)}</span>
          <select data-f="target" aria-label="Where ${esc(a.name)} goes"><option value="">Add as a new account</option>${usable.map(u => `<option value="${u.code}" ${u.code === a.target ? 'selected' : ''}>${u.code} · ${esc(u.name)}</option>`).join('')}</select>
          <input data-f="code" pattern="[0-9]{3,8}" required maxlength="8" value="${esc(a.target ? '' : a.code)}" aria-label="New number for ${esc(a.name)}">
          <select data-f="kind" required aria-label="Type for ${esc(a.name)}"><option value="">Type…</option>${books.types.map(t => `<option ${t === a.kind ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`).join('')}
      <footer><button class="primary">${balances ? 'Save and review balances' : 'Save'}</button></footer></form>`)
    const rows = [...dialog.querySelectorAll('[data-i]')]
    const part = (row,name) => row.querySelector(`[data-f=${name}]`)
    const show = row => {
      const fresh = !part(row,'target').value
      for (const name of ['code','kind']) part(row,name).disabled = part(row,name).hidden = !fresh
    }
    rows.forEach(row => {
      show(row)
      part(row,'target').onchange = () => show(row)
    })
    find('form').onsubmit = event => {
      event.preventDefault()
      busy(event.target.querySelector('.primary'),async () => {
        const added = [], matched = [], lines = {}
        for (const row of rows) {
          const a = accounts[row.dataset.i], code = part(row,'target').value || part(row,'code').value.trim()
          if (!part(row,'target').value) added.push({code,name:a.name,kind:part(row,'kind').value,role:a.role})
          matched.push({key:a.key,code}) // A new account is a choice to remember too.
          lines[code] = (lines[code] || 0n)+BigInt(a.cents)
        }
        await ask('import',{accounts:added,matched,contacts:found.contacts,changes:found.changed,source:found.source})
        dialog.close()
        await load()
        const finish = () => after?.(rows.map(row => ({name:accounts[row.dataset.i].name,cents:accounts[row.dataset.i].cents,
          code:part(row,'target').value || part(row,'code').value.trim()})))
        if (!balances) finish()
        else openOpening({source:found.source,date:found.date,lines,after:finish,
          documents:found.documents.map(d => ({...d,amount:decimal(BigInt(d.cents))}))})
      })
    }
  }

  const shown = (field,value) => value === null || value === '' ? 'blank' : field === 'terms' ? plural(value,'day') : value

  // The Switch to B.A.R.T.A guide opens this page and hands over the files it checked. Both pages are on this computer.
  // It can only fill in the review screen: the person signed in here still decides, with their own role.
  let guide = null, given = null
  const visit = String(Math.random())
  const tell = message => guide?.source.postMessage({barta:'switch',app:'accounting',...message},guide.origin)
  const role = document.documentElement.dataset.role
  function start() {
    if (!given || !getBooks()) return
    const batch = given
    given = null
    if (role === 'accountant') {
      frame('You can’t import here','<p>Your access to this company is read-only. Ask an owner or bookkeeper to sign in and import.</p>')
      return tell({refused:'Your access to this company in Accounting is read-only. Ask an owner or bookkeeper to import.'})
    }
    if (batch.undo) return getBooks().imported ? undo(getBooks().imported) : tell({refused:'Accounting has no import to undo.'})
    frame('Reading the checked files','<p aria-live="polite">One moment.</p>')
    ask('import/files',{files:batch.files,date:batch.date,order:'MDY',source:batch.source}).then(found => review(found,matched => {
      const books = getBooks(), balance = code => books.accounts.find(a => a.code === code)?.balance ?? '0'
      const carried = kind => books.documents.filter(d => d.kind === kind && d.opening).length
      const names = kind => books.contacts.filter(c => c.kind === kind).map(c => c.name)
      tell({done:true,company:document.documentElement.dataset.company ?? null,customers:names('customer'),vendors:names('vendor'),
        invoices:carried('invoice'),bills:carried('bill'),receivable:balance('1100'),payable:balance('2000'),
        accounts:matched.map(a => ({...a,balance:balance(a.code)})),changed:found.changed.length,added:found.contacts.length})
      frame('Imported','<p>Go back to the guide to compare the totals with your old system.</p><footer><button type="button" class="primary" id="done">Done</button></footer>')
      find('#done').onclick = () => dialog.close()
    })).catch(error => { frame('Nothing was imported',''); fail(error) })
  }
  addEventListener('message',event => {
    if (!window.opener || event.source !== window.opener || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(event.origin) || event.data?.barta !== 'switch') return
    guide = event
    if (event.data.hello) tell({ready:!!getBooks(),page:visit})
    else if (event.data.batch) { given = event.data.batch; start() }
  })
  document.addEventListener('booksready',start)

  // Coming back from the other software's site.
  const back = location.hash.match(/^#import=([\w-]{20,80})$/)
  if (back) document.addEventListener('booksready',() => {
    history.replaceState(null,'',location.pathname)
    read(back[1])
  },{once:true})

  return choose
}
