import { evidenceGaps } from './evidence.js';
// Keep Dispatch as the only owner of shipment arithmetic. Capacity is local
// to this sale, net of work already promised to other customers.
export function unitsToPlan(sale) {
  const n = sale.dispatch?.remaining;
  return sale.status === 'confirmed' && Number.isSafeInteger(n) && n > 0 && n <= sale.qty ? n : null;
}

export function comparePacking(left, values) {
  if (!Number.isSafeInteger(left) || left <= 0 || values.length !== 5 ||
      !values.every(v => /^\d{1,9}$/.test(v))) return null;
  const [base, shift, shiftCost, partner, partnerCost] = values.map(Number);
  const plans = [['Regular hours', 0, 0], ['Extra shift', shift, shiftCost], ['Outside help', partner, partnerCost]]
    .map(([name, extra, cost]) => {
      const covered = Math.min(left, base + extra);
      return { name, cost, covered, gap:left - covered };
    });
  const complete = plans.filter(p => !p.gap);
  const least = Math.min(...complete.map(p => p.cost));
  return { plans, best:complete.filter(p => p.cost === least),
    short:Math.min(...plans.map(p => p.gap)) };
}

const fields = ['Regular capacity (units)', 'Extra shift (added units)', 'Shift cost ($)', 'Outside help (added units)', 'Outside cost ($)'];
const usd = new Intl.NumberFormat('en-US', { style:'currency', currency:'USD', maximumFractionDigits:0 });

export function packingPanel(sale, tasks = 0) {
  const left = unitsToPlan(sale);
  if (sale.status !== 'confirmed' || sale.dispatch?.remaining === 0) return '';
  if (left === null) return '<p class="muted">Check Demand Desk and Shipping before planning capacity. The remaining quantity is uncertain.</p>';
  const received = sale.stages?.received;
  const parts = !received ? 'Parts receipts are unverified.' : received.done < received.total
    ? 'Some parts still need a receipt.' : '';
  return `<details class="packing"><summary>Compare packing options · ${left} left</summary>
    <p>How many units can you pack for this sale before pickup? Allow for parts, other orders and transit time. Compare each option separately.</p>
    <div class="capacity">${fields.map(label => `<label>${label}<input inputmode="numeric" autocomplete="off" placeholder="Enter amount"></label>`).join('')}</div>
    <div role="status" aria-atomic="true"></div>
    <p class="caution">${parts} ${tasks ? `Open tasks below · ${tasks}.` : ''} Capacity alone cannot confirm delivery.</p>
    <small>What-if only · Whole US dollars in extra costs. Snapshot at opening. Closing the order clears your entries.</small>
  </details>`;
}

export function connectPacking(root, sale) {
  const box = root.querySelector('.packing');
  if (!box) return;
  const left = unitsToPlan(sale);
  const output = box.querySelector('[role=status]');
  function update() {
    const result = comparePacking(left, Array.from(box.querySelectorAll('input'), el => el.value.trim()));
    if (!result) {
      output.textContent = 'Enter five whole numbers from 0 to 999,999,999. Use zero for no added capacity or cost.';
      return;
    }
    const { plans, best, short } = result;
    const message = short ? `Still short by at least ${short}. Check another pickup time or more capacity.`
      : !plans[0].gap ? 'Regular hours cover the remaining units.'
      : `Lowest extra cost for full coverage · ${best.map(p => p.name).join(' or ')} at ${usd.format(best[0].cost)}`;
    output.innerHTML = `<strong>${message}</strong>${plans.map(p => `
      <div class="option"><b>${p.name}</b><span>${usd.format(p.cost)}</span>
      <progress aria-label="${p.name} units covered" value="${p.covered}" max="${left}"></progress>
      <span>${p.covered} of ${left} covered · ${p.gap ? p.gap + ' short' : 'Full capacity'}</span></div>`).join('')}`;
  }
  box.addEventListener('input', update);
  update();
}

// One shared window, measured in whole minutes. Earlier due dates win ties
// after the optional first pick. Unused time can fit a shorter job below it.
export function allocateWindow(minutes, lines, first = '') {
  if (!Number.isSafeInteger(minutes) || minutes < 0) return null;
  const seen = new Set();
  for (const { id, left, rate, available = left } of lines) {
    if (!id || seen.has(id) || !Number.isSafeInteger(left) || left <= 0 ||
        !Number.isSafeInteger(available) || available < 0 || available > left ||
        !Number.isSafeInteger(rate) || rate <= 0) return null;
    seen.add(id);
  }
  if (first && !seen.has(first)) return null;
  const queue = [...lines].sort((a, b) => Number(b.id === first) - Number(a.id === first)
    || (a.due || '9999-12-31').localeCompare(b.due || '9999-12-31') || a.id.localeCompare(b.id));
  let free = minutes;
  const rows = queue.map(line => {
    const units = Math.min(line.available ?? line.left, Math.floor(free / line.rate));
    free -= units * line.rate;
    return { ...line, units, short:line.left - units };
  });
  return { rows, free };
}

export function windowLines(sales) {
  const ready = [], unknown = [];
  for (const sale of sales) {
    if (sale.status !== 'confirmed' || sale.dispatch?.remaining === 0) continue;
    const left = unitsToPlan(sale);
    if (left === null) unknown.push(sale.id);
    else ready.push({ id:sale.id, due:sale.due, label:sale.label, left, receipts:sale.stages?.received, refs:(sale.documents ?? []).map(d => d.id) });
  }
  return { ready, unknown };
}

// Maintenance posts human-readable tasks. Recorded minutes are historical,
// not a forecast. Keep the source visible and never total cross-role copies.
export function maintenanceNotes(tasks) {
  return tasks.filter(t => t.state === 'open' && t.detail?.startsWith('Maintenance / ') &&
    t.refs?.some(ref => /^WO-\d+$/.test(ref)));
}

const validDay = day => /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) &&
  new Date(day).toISOString().slice(0,10) === day;

export function shiftImpact(minutes, down, day, lines, first = '') {
  if (!validDay(day) || !Number.isInteger(minutes) || minutes < 0 || minutes > 1440 ||
      !Number.isInteger(down) || down < 0 || down > minutes ||
      lines.some(l => l.cost != null && (!Number.isSafeInteger(l.cost) || l.cost < 0))) return null;
  const plan = allocateWindow(minutes - down, lines, first);
  if (!plan) return null;
  let exposure = 0n, unpriced = 0, dueShort = 0;
  for (const row of plan.rows) {
    row.materialGap = row.left - (row.available ?? row.left);
    row.timeGap = row.short - row.materialGap;
    row.deadline = !validDay(row.due) ? 'Unknown date' : row.due < day ? 'Past due at shift' :
      row.due === day ? 'Due on shift date' : 'Due later';
    if (!row.short || row.deadline === 'Due later') continue;
    if (row.deadline === 'Unknown date') {
      unpriced++;
      continue;
    }
    dueShort++;
    if (row.cost == null) unpriced++;
    else {
      row.exposure = BigInt(row.short) * BigInt(row.cost);
      exposure += row.exposure;
    }
  }
  return { ...plan, dueShort, unpriced, exposure:unpriced ? null : exposure };
}

export function connectWindow(root, sales, today, tasks, feeds, onReview) {
  const { ready, unknown } = windowLines(sales);
  const add = (parent, tag, text = '') => {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  };
  if (unknown.length) add(root, 'p', 'Outside this estimate · verify dispatch for ' + unknown.join(', '));
  if (!ready.length) {
    add(root, 'p', 'No confirmed lines with a known quantity left to pack.');
    return;
  }
  const field = (parent, label, value = '') => {
    const input = add(add(parent, 'label', label), 'input');
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
    input.value = value;
    return input;
  };
  const notes = maintenanceNotes(tasks);
  if (notes.length) {
    const details = add(root, 'details');
    add(details, 'summary', 'Open maintenance tasks · ' + notes.length);
    add(details, 'small', 'Recorded time can repeat across tasks. Count only the overlap with this station and shift, once.');
    for (const t of notes) {
      add(details, 'b', t.title);
      add(details, 'small', t.detail);
    }
  }
  const controls = add(root, 'div');
  controls.className = 'window-controls';
  const day = add(add(controls, 'label', 'Shift date'), 'input');
  day.type = 'date';
  day.min = day.value = today;
  const choose = add(add(controls, 'label', 'Pack first'), 'select');
  add(choose, 'option', 'Earliest due').value = '';
  const budget = field(controls, 'Minutes after breaks');
  const down = field(controls, 'Equipment downtime (min)', '0');
  const summary = add(root, 'div');
  summary.className = 'window-total';
  summary.setAttribute('role', 'status');
  add(root, 'small', 'Ready units are finished units available to this line alone. Receipts do not confirm stock. Enter 0 ready to hold. Optional cost is estimated USD per unit left unpacked by its due date.');
  const review = add(root, 'button', 'Compare recovery plans');
  review.className = 'button primary';
  review.type = 'button';
  let snapshot;
  review.onclick = () => { if (snapshot) onReview(snapshot); };
  const cards = ready.map(line => {
    const card = add(root, 'section');
    const info = add(card, 'div');
    add(info, 'b', line.id + ' · ' + line.label);
    add(info, 'small', 'Due ' + (line.due || 'unknown') + ' · ' + line.left + ' left');
    const r = line.receipts;
    add(info, 'small', r ? (r.total ? 'Parts received · ' + r.done + ' of ' + r.total : 'No parts listed') :
      'Receipts unverified').className = !r || r.done < r.total ? 'receipt' : '';
    const inputs = add(card, 'div');
    inputs.className = 'line-inputs';
    const rate = field(inputs, 'Min per unit');
    const stock = field(inputs, 'Ready units');
    const cost = field(inputs, 'USD per late unit');
    const result = add(card, 'div');
    result.className = 'allocation';
    return { line, rate, stock, cost, result };
  });
  function read(input) {
    return /^\d{1,16}$/.test(input.value) && Number.isSafeInteger(+input.value) ? +input.value : NaN;
  }
  function update() {
    snapshot = null;
    review.disabled = true;
    const selected = choose.value;
    choose.length = 1;
    const lines = [];
    let error = '';
    for (const { line, rate, stock, cost, result } of cards) {
      result.replaceChildren();
      const available = read(stock);
      const speed = read(rate);
      const price = cost.value === '' ? null : read(cost);
      if (!(available >= 0 && available <= line.left)) error ||= line.id + ' · Enter ready units from 0 to ' + line.left + '.';
      else if (available && !(speed > 0)) error ||= line.id + ' · Enter positive whole minutes per unit.';
      else if (Number.isNaN(price)) error ||= line.id + ' · Use whole dollars or leave cost blank.';
      if (available > 0) add(choose, 'option', line.id).value = line.id;
      // A held row has zero capacity but stays in the deadline and cost totals.
      lines.push({ ...line, rate:available === 0 ? 1 : speed, available, cost:price });
    }
    if (lines.some(l => l.id === selected && l.available > 0)) choose.value = selected;
    const minutes = read(budget), lost = read(down);
    if (!validDay(day.value) || day.value < today) error = 'Choose a shift date on or after ' + today + '.';
    else if (!(minutes >= 0 && minutes <= 1440)) error = 'Enter 0 to 1,440 minutes for one day.';
    else if (!(lost >= 0 && lost <= minutes)) error = 'Downtime must be between 0 and the shift minutes.';
    if (error) { summary.textContent = error; return; }
    const plan = shiftImpact(minutes, lost, day.value, lines, choose.value);
    if (!plan) { summary.textContent = 'Check the sale references and inputs.'; return; }
    snapshot = {version:1, title:day.value+' shift', currency:'USD', day:day.value, minutes, down:lost,
      budget:0, goal:'cost', checked:false, reorder:false, first:choose.value, target:lines[0].id,
      lines:lines.map(l => ({...l, hold:l.available === 0})), gaps:evidenceGaps(feeds,unknown),
      notes:notes.map(n => n.title+' · '+n.detail)};
    review.disabled = false;
    const base = choose.value ? shiftImpact(minutes, lost, day.value, lines) : plan;
    const normal = new Map(base.rows.map(row => [row.id, row.units]));
    const outputs = new Map(cards.map(c => [c.line.id, c.result]));
    const changes = [];
    for (const [i, row] of plan.rows.entries()) {
      const result = outputs.get(row.id);
      const delta = row.units - normal.get(row.id);
      if (delta) changes.push(row.id + ' ' + (delta > 0 ? '+' : '') + delta);
      add(result, 'b', `#${i+1} · ${row.units} of ${row.left} units · ${row.units * row.rate} min`);
      const bar = add(result, 'progress');
      bar.max = row.left;
      bar.value = row.units;
      bar.setAttribute('aria-label', row.id + ' planned units');
      add(result, 'span', row.short ? `${row.materialGap} not ready · ${row.timeGap} short on time` : 'Fits this window');
      add(result, 'small', row.deadline + (row.exposure != null ? ' · ' + usd.format(row.exposure) + ' estimated' : ''));
    }
    summary.textContent = `${minutes - lost - plan.free} min used · ${lost} down · ${plan.free} free`;
    add(summary, 'small', `${plan.dueShort} due or overdue lines short · ${unknown.length} excluded`);
    add(summary, 'b', plan.unpriced ? 'Estimate incomplete · check dates or costs' :
      'Estimated shortfall cost · ' + usd.format(plan.exposure));
    if (lost && plan.exposure != null) {
      const full = shiftImpact(minutes, 0, day.value, lines, choose.value);
      if (full.exposure != null) add(summary, 'small', 'Cost vs no downtime · ' + usd.format(plan.exposure - full.exposure));
    }
    if (choose.value) {
      add(summary, 'small', changes.length ? 'Units vs earliest due · ' + changes.join(' / ') : 'Same quantities as earliest due.');
      if (plan.exposure != null && base.exposure != null)
        add(summary, 'small', 'Cost vs earliest due · ' + usd.format(plan.exposure - base.exposure));
    }
  }
  root.addEventListener('input', update);
  update();
}
