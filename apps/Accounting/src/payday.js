// Make payday: what is in the bank against what has to go out by payday, and the moves that could close a gap.
// It only reads the books and what the other apps share. Nothing is posted, sent or saved.
const paydayStep = (day,n) => new Date(Date.parse(day)+n*864e5).toISOString().slice(0,10)
const HARD_LATE = 60 // After this many days late, a call alone rarely brings the money in time.

// How late this customer usually pays, from the last 12 invoices they paid in full. Null with fewer than 3.
function payHabit(books,contact) {
  const late = books.documents.filter(d => d.kind === 'invoice' && d.contact === contact && !d.void_entry && d.payments.length && !documentSums(d).balance)
    .map(d => ({due:d.due,paid:d.payments.map(p => p.day).sort().at(-1)})).sort((a,b) => a.paid < b.paid ? -1 : a.paid > b.paid ? 1 : 0).slice(-12)
    .map(d => Math.round((Date.parse(d.paid)-Date.parse(d.due))/864e5)).sort((a,b) => a-b)
  return late.length < 3 ? null : {count:late.length,days:late[Math.floor(late.length/2)]}
}

// A payroll already posted for a payday still to come says what it costs, and when. Otherwise the last one
// posted from Payroll's file suggests the next. People check both and can change them.
function nextPayroll(books,today) {
  const undone = new Set(books.reversals.map(r => r.entry)), expense = new Set(books.accounts.filter(a => a.kind === 'Expense').map(a => a.code))
  const from = new Set((books.payroll_sources || []).map(p => p.entry))
  const posted = books.entries.filter(e => from.has(e.id) && !undone.has(e.id)).sort((a,b) => a.day < b.day ? -1 : a.day > b.day ? 1 : a.id-b.id)
  const cost = e => e.lines.reduce((n,l) => expense.has(l.code) ? n+BigInt(l.cents) : n,0n)
  const past = posted.filter(e => e.day <= today), ahead = posted.filter(e => e.day > today && e.day <= paydayStep(today,60))
  // Two payrolls for one payday, such as a bonus beside the regular one, are paid together.
  // A day that holds only a reversal from Payroll, or a payroll and its reversal, has nothing to pay.
  const due = day => ahead.filter(e => e.day === day).reduce((n,e) => n+cost(e),0n), first = ahead.find(e => due(e.day) > 0n)
  if (first) return {payday:first.day,last:past.at(-1)?.day,cents:due(first.day),posted:true}
  const last = past.at(-1), before = past.findLast(e => e.day < last.day)
  let payday = paydayStep(today,(12-new Date(today).getUTCDay())%7) // This Friday.
  if (before) {
    const gap = (Date.parse(last.day)-Date.parse(before.day))/864e5
    for (payday = last.day; payday < today || payday === last.day;) payday = paydayStep(payday,gap)
  }
  return {payday,last:last?.day,cents:last ? cost(last) : 0n}
}

// The fewest moves that cover the gap. The last one is the smallest that is enough, and our own money comes before a favor.
function fewestMoves(moves,gap) {
  const left = moves.filter(m => !m.hard).sort((a,b) => a.cents < b.cents ? 1 : a.cents > b.cents ? -1 : a.favor-b.favor), chosen = []
  while (gap > 0n && left.length) {
    const enough = left.filter(m => m.cents >= gap), next = enough.filter(m => !m.favor).at(-1) ?? enough.at(-1) ?? left[0]
    chosen.push(next.id)
    left.splice(left.indexOf(next),1)
    gap -= next.cents
  }
  return chosen
}

// purchasing and shipping are what those pages of Ledger show, or null when they aren't connected or can't be read.
function paydayPlan(books,{purchasing=null,shipping=null,today,payday,payroll}) {
  const open = kind => books.documents.filter(d => d.kind === kind).map(d => ({...d,balance:documentSums(d).balance})).filter(d => d.balance > 0n)
  const total = (list,of='balance') => list.reduce((n,d) => n+d[of],0n)
  const codes = new Set(books.accounts.filter(a => a.role === 'Cash').map(a => a.code))
  const cash = books.entries.reduce((n,e) => e.day > today ? n : e.lines.reduce((n,l) => codes.has(l.code) ? n+BigInt(l.cents) : n,n),0n)
  const moves = [], later = [], expected = [], unknown = [], habits = new Map()
  const soon = terms => terms !== null && terms !== undefined && paydayStep(today,terms) <= payday

  for (const d of open('invoice')) {
    if (d.due > payday) continue
    if (!habits.has(d.contact)) habits.set(d.contact,payHabit(books,d.contact))
    const habit = habits.get(d.contact), late = Math.round((Date.parse(today)-Date.parse(d.due))/864e5)
    if (late <= 0 && habit && paydayStep(d.due,Math.max(0,habit.days)) <= payday) {
      expected.push(d)
      continue
    }
    const usual = !habit ? 'They haven’t paid enough invoices yet to show a habit.'
      : habit.days > 0 ? `They usually pay ${habit.days} ${habit.days === 1 ? 'day' : 'days'} late.` : 'They usually pay on time.'
    moves.push({id:'invoice-'+d.id,kind:'call',cents:d.balance,favor:false,hard:late > HARD_LATE,document:d.id,
      title:`Call ${d.party} about invoice ${d.number}`,
      why:(late > 0 ? `It is ${late} ${late === 1 ? 'day' : 'days'} late. ` : `It is due ${dayLabel(d.due)}. `)+usual,
      risk:late > HARD_LATE ? `It is more than ${HARD_LATE} days late, so don’t count on it.` : 'They have to pay by payday.'})
  }

  const bills = open('bill').filter(d => d.due <= payday)
  for (const d of bills) if (d.due >= today) moves.push({id:'bill-'+d.id,kind:'bill',cents:d.balance,favor:true,hard:false,document:d.id,
    title:`Ask ${d.party} to wait for bill ${d.number}`,why:`It is due ${dayLabel(d.due)}.`,risk:'They have to agree first. You still owe it after payday.'})

  const arriving = []
  for (const o of purchasing?.orders ?? []) {
    const value = of => o.lines.reduce((n,l) => n+BigInt(l.price)*BigInt(Math.max(0,of(l))),0n), cents = value(l => l.limit-l.billed)
    if (!cents) continue
    if (!o.due || o.terms === null || o.terms === undefined) {
      unknown.push(o.id)
      continue
    }
    if (paydayStep(o.due,o.terms) > payday) continue
    arriving.push({id:o.id,party:o.party,cents})
    const coming = value(l => l.limit-Math.max(l.received,l.billed))
    if (coming) moves.push({id:'order-'+o.id,kind:'order',cents:coming,favor:true,hard:false,order:o.id,
      title:`Ask ${o.party} to bring order ${o.id} after payday`,why:`It is due ${dayLabel(o.due)}, and ${o.terms ? `payment is due ${o.terms} days later` : 'you pay on delivery'}.`,
      risk:'They have to agree. Check in Demand Desk that no promised build needs it first.'})
  }

  const sent = shipping && !shipping.blocked ? shipping : null
  const sale = (m,terms,cents) => {
    if (m.problem) later.push({...m,cents:null,risk:m.problem})
    else if (cents && soon(terms)) moves.push({...m,cents,favor:false,hard:false,risk:`${terms ? `Their terms are ${terms} days. ` : 'They pay when they get it. '}They have to pay by payday.`})
    else later.push({...m,cents,risk:cents === null ? 'Ledger can’t see an agreed price.' : terms === null || terms === undefined ? 'No payment terms are set for this customer.'
      : `They have ${terms} days to pay, so it won’t help this payday.`})
  }
  for (const s of sent?.waiting ?? []) sale({id:'pack-'+s.id,kind:'ship',shipment:s.id,problem:s.problem,title:`Send packed order ${s.id} to ${s.party ?? 'the customer'}`,
    why:`${s.units} ${s.units === 1 ? 'unit is' : 'units are'} packed and still here.`},s.terms,s.value === null ? null : BigInt(s.value))
  for (const s of sent?.shipments ?? []) {
    if (!s.to_invoice || s.closed || s.cancelled || s.problem) continue
    const lines = s.lines.map(l => ({...l,left:l.sent-l.returned-l.invoiced+l.credited})).filter(l => l.left > 0)
    sale({id:'ship-'+s.id,kind:'invoice',shipment:s.id,title:`Invoice ${s.party ?? 'the customer'} for shipment ${s.id}`,
      why:`It left ${dayLabel(s.date)}, and nobody has billed all of it.`},s.terms,lines.some(l => l.price === null) ? null : lines.reduce((n,l) => n+BigInt(l.price)*BigInt(l.left),0n))
  }

  const gap = payroll+total(bills)+total(arriving,'cents')-cash-total(expected)
  moves.sort((a,b) => a.hard-b.hard || a.favor-b.favor || (a.cents < b.cents ? 1 : a.cents > b.cents ? -1 : 0))
  return {cash,expected,bills,arriving,unknown,gap,moves,later,best:fewestMoves(moves,gap),
    totals:{expected:total(expected),bills:total(bills),arriving:total(arriving,'cents')}}
}

// What to hand to other people. It names the work and never the balance or the payroll.
function paydayJobs(moves) {
  return moves.map(m => '- '+m.title+(m.kind === 'call' || m.kind === 'bill' ? '' : '. '+m.why)).join('\n')
}
if (typeof module !== 'undefined') module.exports = {payHabit,nextPayroll,fewestMoves,paydayPlan,paydayJobs}

function createPaydayPanel({escapeText:esc,money,decimal,go}) {
  const {orders,shipments} = document.documentElement.dataset
  const kept = {payday:null,amount:null,on:new Set()} // Only while this page is open.
  const dollars = n => money(n).replace(/\.00$/,'')
  const row = (label,n,note='') => `<li><span>${label}${note && `<small>${note}</small>`}</span><b>${n < 0n ? '−'+money(-n) : money(n)}</b></li>`
  const many = (n,one) => `${n} ${one}${n === 1 ? '' : 's'}`

  async function read(url) {
    try {
      const response = await fetch(url)
      if (!response.ok) throw Error(await response.json())
      return await response.json()
    } catch (error) { return {error:error instanceof TypeError ? 'Ledger didn’t answer.' : error.message} }
  }

  return async function show(view,books) {
    const now = new Date(), today = new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,10), guess = nextPayroll(books,today)
    // What this page filled in follows the books, such as a payroll posted since. What a person typed stays.
    const filled = {payday:guess.payday,amount:guess.cents > 0n ? decimal(guess.cents) : ''}
    for (const k of ['payday','amount']) if (kept[k] === null || kept[k] === kept.filled?.[k]) kept[k] = filled[k]
    kept.filled = filled
    const root = document.createElement('div')
    root.className = 'payday'
    root.innerHTML = '<p class="empty">Looking at what’s coming in and going out…</p>'
    view.replaceChildren(root)
    const [purchasing,shipping] = await Promise.all([orders ? read('purchasing') : null,shipments ? read('shipping') : null])
    if (!root.isConnected) return
    root.innerHTML = `<div class="paydayAsk"><label>Payday<input type="date" id="payday" required min="${today}" max="${paydayStep(today,60)}" value="${kept.payday}"></label>
      <label>Payroll and its taxes<input id="paydayAmount" inputmode="decimal" maxlength="13" placeholder="0.00" value="${kept.amount}"></label>
      <p>${guess.posted ? `This is the payroll for ${dayLabel(guess.payday)}, as posted from Payroll’s file.` : guess.last ? `Filled in from the payroll posted ${dayLabel(guess.last)}. Change it to this one, or post this one from Payroll’s file first.` : 'Copy the total cost from Payroll, or post the approved payroll from its file first. Ledger doesn’t keep what you type here.'}</p></div><p id="paydaySaid" role="status"></p><div id="paydayPlan"></div>`
    const box = root.querySelector('#paydayPlan'), day = root.querySelector('#payday'), amount = root.querySelector('#paydayAmount')

    let said = '' // What a screen reader hears once the amount is typed.
    const say = () => { root.querySelector('#paydaySaid').textContent = said }

    function draw(focus,typing) {
      said = ''
      kept.payday = day.value
      kept.amount = amount.value
      const typed = amount.value.trim().replace(/[$,]/g,'')
      if (!day.value || !day.validity.valid) return box.innerHTML = '<p class="empty" role="status">Choose a payday in the next 60 days.</p>'
      if (!/^\d{1,10}(\.\d{1,2})?$/.test(typed) || !Number(typed)) return box.innerHTML = '<p class="empty" role="status">Enter what this payroll costs, and the moves show up here.</p>'
      const [whole,part=''] = typed.split('.'), payroll = BigInt(whole+part.padEnd(2,'0'))
      const plan = paydayPlan(books,{purchasing:purchasing?.error ? null : purchasing,shipping:shipping?.error ? null : shipping,today,payday:day.value,payroll})
      const chosen = plan.moves.filter(m => kept.on.has(m.id)), found = chosen.reduce((n,m) => n+m.cents,0n), left = plan.gap-found
      const name = new Date(day.value).toLocaleDateString('en-US',{weekday:'long',timeZone:'UTC'}), all = plan.moves.filter(m => !m.hard).reduce((n,m) => n+m.cents,0n)
      const isBest = plan.best.length === chosen.length && plan.best.every(id => kept.on.has(id))
      const headline = plan.gap <= 0n ? `${name} is covered, with ${dollars(-plan.gap)} left over`
        : left <= 0n ? `${name} is covered if ${chosen.length === 1 ? 'this comes' : 'these come'} through, with ${dollars(-left)} left over`
        : found ? `Still ${dollars(left)} short for ${name}` : `You’re ${dollars(left)} short for ${name}`
      const under = plan.gap <= 0n ? 'You don’t need any of the moves below. They still bring money in sooner.'
        : !plan.moves.length ? 'Ledger sees no moves that bring money in by then. Talk to your bank or accountant early.'
        : all < plan.gap ? `All the likely moves together still leave you ${dollars(plan.gap-all)} short. Talk to your bank or accountant early.`
        : `${many(plan.best.length,'move')} can cover it.`
      const scale = [plan.gap,found].reduce((a,b) => a > b ? a : b), width = n => Number(n*10000n/(scale || 1n))/100
      let at = 0
      const bar = plan.gap <= 0n ? '' : `<svg class="paydayBar" viewBox="0 0 100 8" preserveAspectRatio="none" role="img" aria-label="${money(found)} found of the ${money(plan.gap)} you need"><rect width="100" height="8" class="need"/>${
        chosen.map(m => { const x = at, w = width(m.cents); at += w; return `<rect x="${x}" width="${Math.max(0,w-.3)}" height="8" class="${m.favor ? 'favor' : 'own'}"/>` }).join('')}${
        found > plan.gap ? `<rect x="${Math.min(99.5,width(plan.gap))}" width=".5" height="8" class="mark"/>` : ''}</svg><p class="paydayFound"><b>${dollars(found)}</b> found of the <b>${dollars(plan.gap)}</b> you need</p>`
      const warn = [purchasing?.error && `Orders can’t be read. ${purchasing.error}`,shipping?.error && `Shipments can’t be read. ${shipping.error}`,
        ...(purchasing?.problems ?? []),...(shipping?.problems ?? [])].filter(Boolean)
      const notes = [!orders && 'Purchasing Manager isn’t connected, so orders on the way aren’t counted.',
        !shipments && 'Shipping & Receiving isn’t connected, so Ledger can’t see what is packed or left without an invoice.',
        plan.unknown.length && `${many(plan.unknown.length,'order')} without a delivery date or payment terms ${plan.unknown.length === 1 ? 'isn’t' : 'aren’t'} counted: ${plan.unknown.map(esc).join(', ')}.`,
        'Cards, loans, sales tax and anything not entered yet aren’t counted.'].filter(Boolean)
      const waiting = books.bank.reduce((n,b) => n+(b.waiting || 0),0)
      if (waiting) notes.unshift(`${many(waiting,'bank transaction')} still to sort or match, so cash may be off.`)
      const open = m => m.id.startsWith('pack-') ? '<span></span>' : `<button type="button" class="link" data-open="${esc(m.id)}">Open</button>` // Ledger doesn't list a shipment until it leaves.
      box.innerHTML = `${warn.map(p => `<p class="warning">${esc(p)}</p>`).join('')}
        <div class="paydayTop"><div><h2 class="${left > 0n ? 'short' : 'covered'}">${headline}</h2><p>${under}</p>${bar}</div>
          <ul>${row('In the bank and cash accounts today',plan.cash)}${row('Due in from customers who pay on time',plan.totals.expected,plan.expected.length ? many(plan.expected.length,'invoice') : '')}
            ${row('Payroll and its taxes',-payroll)}${row('Bills due by payday',-plan.totals.bills,plan.bills.length ? many(plan.bills.length,'bill') : '')}
            ${plan.arriving.length ? row('Orders to pay for by payday',-plan.totals.arriving,plan.arriving.map(o => esc(o.id)).join(', ')) : ''}
            <li class="sum"><span>If nobody does anything</span><b>${plan.gap > 0n ? '−' : ''}${money(plan.gap > 0n ? plan.gap : -plan.gap)}</b></li></ul></div>
        <div class="paydayMoves"><div class="cardTop"><h3>Moves before payday</h3>${plan.best.length ? `<button type="button" class="${isBest ? '' : 'primary'}" id="paydayBest">${isBest ? 'Clear the moves' : 'Take the fewest moves'}</button>` : ''}</div>
          ${plan.moves.map(m => `<div class="move${m.hard ? ' hard' : ''}"><label class="tick"><input type="checkbox" data-move="${esc(m.id)}"${kept.on.has(m.id) ? ' checked' : ''}><span><b>${esc(m.title)}</b><small>${esc(m.why)} ${esc(m.risk)}</small></span></label>${open(m)}<b class="amount">${money(m.cents)}</b></div>`).join('') || '<p>No overdue invoices, bills or orders that could move.</p>'}
          ${chosen.length ? '<p class="paydayCopy"><button type="button" id="paydayCopy">Copy the jobs</button> <span role="status">The list names the work, never your balance.</span></p>' : ''}</div>
        ${plan.later.length ? `<div class="paydayMoves"><h3>Worth doing today, but can’t count for this payday</h3>${plan.later.map(m => `<div class="move"><span><b>${esc(m.title)}</b><small>${esc(m.why)} ${esc(m.risk)}</small></span>${open(m)}<b class="amount">${m.cents === null ? '–' : money(m.cents)}</b></div>`).join('')}</div>` : ''}
        <div class="paydayNotes"><p>A move counts here as soon as you tick it. In the books it counts once the payment is recorded. Prices leave out sales tax, freight and deposits.</p>${notes.map(n => `<p>${n}</p>`).join('')}</div>`
      said = `${headline}. ${under}`
      if (!typing) say()
      if (focus) box.querySelector(focus)?.focus()

      box.onchange = event => {
        const id = event.target.dataset.move
        if (!id) return
        event.target.checked ? kept.on.add(id) : kept.on.delete(id)
        draw(`[data-move="${CSS.escape(id)}"]`)
      }
      box.onclick = async event => {
        const button = event.target.closest('button')
        if (button?.id === 'paydayBest') {
          kept.on = new Set(isBest ? [] : plan.best)
          draw('#paydayBest')
        } else if (button?.id === 'paydayCopy') {
          const said = box.querySelector('.paydayCopy span'), text = paydayJobs(chosen)
          try {
            await navigator.clipboard.writeText(text)
            said.textContent = 'Copied. Paste it into a message.'
          } catch { said.textContent = 'This browser won’t copy. Select the moves above instead.' }
        } else if (button?.dataset.open) {
          const m = [...plan.moves,...plan.later].find(m => m.id === button.dataset.open)
          if (m.document) go(m.kind === 'bill' ? 8 : 7,{view:0,detail:m.document})
          else go(m.order ? 8 : 7,{view:m.order ? 3 : 4})
        }
      }
    }
    day.onchange = () => draw()
    amount.oninput = () => draw(null,true)
    amount.onchange = say // Drawing again here would take the button away from under the click that left the box.
    draw()
  }
}
