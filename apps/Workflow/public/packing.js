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
