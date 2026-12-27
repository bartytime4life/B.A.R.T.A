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
  for (const { id, left, rate } of lines) {
    if (!id || seen.has(id) || !Number.isSafeInteger(left) || left <= 0 ||
        !Number.isSafeInteger(rate) || rate <= 0) return null;
    seen.add(id);
  }
  if (first && !seen.has(first)) return null;
  const queue = [...lines].sort((a, b) => Number(b.id === first) - Number(a.id === first)
    || (a.due || '9999-12-31').localeCompare(b.due || '9999-12-31') || a.id.localeCompare(b.id));
  let free = minutes;
  const rows = queue.map(line => {
    const units = Math.min(line.left, Math.floor(free / line.rate));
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
    else ready.push({ id:sale.id, due:sale.due, label:sale.label, left, receipts:sale.stages?.received });
  }
  return { ready, unknown };
}

export function connectWindow(root, sales) {
  const { ready, unknown } = windowLines(sales);
  const add = (parent, tag, text = '') => {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  };
  if (unknown.length) add(root, 'p', 'Excluded until dispatch is verified · ' + unknown.join(', '));
  if (!ready.length) {
    add(root, 'p', 'No confirmed lines with a known quantity left to pack.');
    return;
  }
  const field = (parent, label) => {
    const input = add(add(parent, 'label', label), 'input');
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
    input.maxLength = 6;
    return input;
  };
  const controls = add(root, 'div');
  controls.className = 'window-controls';
  const budget = field(controls, 'Available minutes');
  const choose = add(add(controls, 'label', 'Pack first'), 'select');
  add(choose, 'option', 'Earliest due').value = '';
  const summary = add(root, 'div');
  summary.className = 'window-total';
  summary.setAttribute('role', 'status');
  const cards = ready.map(line => {
    const card = add(root, 'section');
    const info = add(card, 'div');
    add(info, 'b', line.id + ' · ' + line.label);
    add(info, 'small', 'Due ' + (line.due || 'unknown') + ' · ' + line.left + ' left');
    const r = line.receipts;
    if (!r || r.done < r.total) add(info, 'small', r ? 'Check missing receipts' : 'Receipts unverified').className = 'receipt';
    const rate = field(card, 'Min per unit');
    const result = add(card, 'div');
    result.className = 'allocation';
    return { line, rate, result };
  });
  function update() {
    const selected = choose.value;
    choose.length = 1;
    const lines = [];
    let incomplete = !/^\d{1,6}$/.test(budget.value);
    for (const { line, rate, result } of cards) {
      result.replaceChildren();
      if (!/^\d{1,6}$/.test(rate.value)) incomplete = true;
      else if (+rate.value) {
        lines.push({ ...line, rate:+rate.value });
        add(choose, 'option', line.id).value = line.id;
      } else result.textContent = 'On hold · no minutes assigned';
    }
    if (lines.some(l => l.id === selected)) choose.value = selected;
    if (incomplete || !lines.length) {
      summary.textContent = incomplete ? 'Enter whole minutes for the window and each line. Use 0 to hold a line.' : 'All lines on hold.';
      return;
    }
    const base = allocateWindow(+budget.value, lines);
    const plan = choose.value ? allocateWindow(+budget.value, lines, choose.value) : base;
    if (!plan || !base) {
      summary.textContent = 'Check the order references before planning.';
      return;
    }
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
      add(result, 'span', row.short ? row.short + ' still to pack' : 'Fits this window');
    }
    const missing = plan.rows.filter(r => r.short).length;
    summary.textContent = `${+budget.value - plan.free} min used · ${plan.free} free · ${missing} of ${lines.length} active lines short`;
    if (choose.value) add(summary, 'small', changes.length ? 'Units vs earliest due · ' + changes.join(' / ') : 'Same quantities as earliest due.');
  }
  root.addEventListener('input', update);
  update();
}
