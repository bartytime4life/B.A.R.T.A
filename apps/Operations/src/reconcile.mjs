import rules from '../docs/alignment/reconciliation.json' with { type: 'json' };
import ownership from '../docs/alignment/ownership.json' with { type: 'json' };
import { reviewReturns } from './returns.mjs';
import { planDispatch } from './dispatch.mjs';

const limits = rules.defaults;
// Local advisories leave the shared contract and its R17 evidence rules intact.
const localChecks = {
  OPS01: { finds: 'Sale shipment cancelled after dispatch', resolver: rules.checks.R17.resolver },
  OPS02: { finds: 'Return conflicts with the original movement or sale', resolver: 'receiver' },
  OPS03: { finds: 'Customer return cancelled after it was recorded', resolver: rules.checks.R17.resolver },
  OPS04: { finds: 'Vendor return cancelled after dispatch', resolver: 'buyer' },
  OPS05: { finds: 'Packed shipment conflicts with current demand', resolver: 'shipper' }
};
const ordered = new Set(['issued', 'in_transit', 'partially_received', 'received', 'closed_short']);
const key = (order, line) => JSON.stringify([order, line]);
const byId = records => new Map(records.map(r => [r.id, r]));
const days = (today, day) => (Date.parse(today) - Date.parse(day)) / 86400000;
// Validated UTC strings may use different fractional precision across producers.
// Remove insignificant trailing zeroes, preserving comparisons within a millisecond.
const instant = at => at.slice(0, 19) + '.' + at.slice(20, -1).replace(/0+$/, '');
const sum = rows => rows.reduce((n, line) => n + BigInt(line.qty), 0n);
const magnitude = n => n < 0n ? -n : n;
const usd = cents => '$' + (BigInt(cents) / 100n).toLocaleString('en-US') + '.' + String(BigInt(cents) % 100n).padStart(2, '0');
function append(map, id, entry) {
  if (!map.has(id)) map.set(id, []);
  map.get(id).push(entry);
}

// Revisions replace the entire record, including lines and withdrawals.
export function latest(events) {
  const groups = new Map();
  for (const event of events) {
    if (!groups.has(event.type)) groups.set(event.type, new Map());
    const group = groups.get(event.type);
    if (!group.has(event.id) || group.get(event.id).rev < event.rev) group.set(event.id, event);
  }
  return Object.fromEntries([...groups].map(([type, group]) => [type, [...group.values()].map(e => e.record)]));
}

// Ledger's books only change while Ledger runs, and it then refreshes its
// summary. After this many days, ask someone to open it instead of guessing.
const booksDays = 7;

export function reconcile({ feeds, events, site, controls, books }, today, audit) {
  const evidence = controls?.asOf === today ? controls : null;
  const verified = name => feeds[name]?.state === 'verified';
  const valid = events.filter(e => verified(e.module));
  const records = latest(valid);
  const available = type => {
    const module = ownership.records[type].owner;
    return verified(module) && feeds[module].types.includes(type);
  };
  const checks = [], findings = [];
  // Missing streams are not evidence of a missing business record.
  function check(code, needs, run, partial = '', full = '') {
    const { finds: title, resolver } = rules.checks[code] ?? localChecks[code];
    const missing = needs.filter(t => !available(t));
    const proof = audit?.checks[code];
    if (run && !missing.length && proof) partial = proof.complete ? '' : proof.note;
    const state = missing.length || !run ? 'unavailable' : partial ? 'partial' : 'checked';
    const note = missing.length ? 'Needs verified ' + missing.map(t => t.replaceAll('_', ' ')).join(' and ') + ' data.'
      : partial || proof?.note || full || 'Checked against the latest published records.';
    checks.push({ code, title, resolver, state, note });
    if (state !== 'unavailable') run((severity, title, detail, action, ...refs) => {
      findings.push({ code, severity, title, detail, action, refs: [...new Set(refs.filter(Boolean))] });
    });
  }

  const { purchase_order: orders = [], material_requirement: requirements = [], requisition: requests = [],
    receipt: receipts = [], vendor_invoice: invoices = [], payment: payments = [], arrival: arrivals = [],
    shipment: shipments = [], demand_signal: demand = [] } = records;
  const activeOrders = orders.filter(o => !['rejected', 'cancelled'].includes(o.status));
  const posted = receipts.filter(r => r.status === 'posted');
  const bills = invoices.filter(b => !['draft', 'void'].includes(b.status));
  const paid = payments.filter(p => ['recorded', 'reconciled'].includes(p.status));
  const orderMap = byId(orders), billMap = byId(bills);
  const lines = new Map(), received = new Map(), billed = new Map();
  for (const order of orders) for (const line of order.lines) lines.set(key(order.id, line.line), line);
  for (const r of posted) for (const l of r.lines) append(received, key(r.purchase_order, l.po_line), { qty: l.qty, id: r.id });
  for (const b of bills) for (const l of b.lines) {
    if (l.purchase_order) append(billed, key(l.purchase_order, l.po_line), { ...l, id: b.id, vendor: b.vendor });
  }

  check('R01', ['purchase_order'], flag => {
    for (const o of activeOrders) for (const l of o.lines) {
      if (!l.mr && l.not_for_production !== true && o.not_for_production !== true) flag('medium', 'Order line lacks a production link',
        `${o.id} line ${l.line} has no requirement or non-production mark.`,
        'Confirm the purpose with the buyer and link the requirement in Purchasing.', o.id, l.item);
    }
  });

  check('R02', ['material_requirement', 'requisition'], flag => {
    const requested = new Set(requests.filter(r => !['withdrawn', 'rejected'].includes(r.status)).flatMap(r => r.lines.map(l => l.mr)));
    for (const r of requirements) {
      if (r.status === 'open' && r.release_date < today && !requested.has(r.id)) flag('high', 'Release date passed',
        `${r.id} had a release date of ${r.release_date} for ${r.qty} of ${r.item}. No active requisition links to it.`,
        'Check supply in Demand Desk and review a request in Purchasing.', r.id, r.item);
    }
  });

  check('R03', ['material_requirement', 'purchase_order'], flag => {
    // Establish an actual change in the MR, never infer one from differing PO quantities.
    const history = new Map(), firstOrder = new Map();
    const commitments = new Set();
    for (const o of orders) if (ordered.has(o.status)) {
      for (const l of o.lines) if (l.mr) commitments.add(key(o.id, l.mr));
    }
    for (const { type, at, record: r, rev } of valid) {
      if (type === 'material_requirement') append(history, r.id, { at: instant(at), rev, qty: r.qty });
      if (type === 'purchase_order' && ordered.has(r.status)) {
        for (const l of r.lines) {
          if (!commitments.has(key(r.id, l.mr))) continue;
          const issued = instant(audit?.issued.get(r.id) ?? at);
          if (!firstOrder.has(l.mr) || issued < firstOrder.get(l.mr).at) {
            firstOrder.set(l.mr, { at: issued, id: r.id });
          }
        }
      }
    }
    for (const [id, order] of firstOrder) {
      const versions = (history.get(id) ?? []).sort((a, b) => a.rev - b.rev);
      const baseline = versions.findLast(v => v.at <= order.at);
      const current = versions.at(-1);
      if (baseline && current.at > order.at && current.qty !== baseline.qty) flag('medium', 'Requirement changed after ordering',
        `${id} changed from ${baseline.qty} to ${current.qty} after ${order.id} was ordered.`,
        'Compare open commitments with the revised plan before ordering more.', id, order.id);
    }
  }, 'Only changes with a published quantity at order time and a subsequent revision are comparable.');

  check('R04', ['purchase_order'], flag => {
    for (const o of orders.filter(o => ['received', 'closed_short'].includes(o.status))) for (const l of o.lines) {
      const details = received.get(key(o.id, l.line)) ?? [];
      if (l.qty !== l.received_qty || (details.length && sum(details) !== BigInt(l.received_qty))) flag('medium', 'Closed order quantity differs',
        `${o.id} line ${l.line} ordered ${l.qty} and reports ${l.received_qty} received.` +
          (details.length ? ` Linked receipts show ${sum(details)}.` : ''),
        'Check posted receipts, reversals and any intentional short closure in Purchasing.', o.id, ...details.map(r => r.id));
    }
  }, 'Uses the order’s cumulative received quantity. Older receipts may lack published lines.');

  check('R05', ['receipt', 'vendor_invoice'], flag => {
    for (const r of posted) {
      const age = days(today, r.received_date);
      const missing = new Set(r.lines.filter(l => !billed.has(key(r.purchase_order, l.po_line))).map(l => l.po_line));
      if (age > limits.receipt_without_invoice_days && missing.size) flag('medium', 'Receipt awaits a bill',
        `${r.id} is ${age} days old. No active bill links to ${r.purchase_order} ${missing.size === 1 ? 'line' : 'lines'} ${[...missing].join(', ')}.`,
        'Look for an unlinked bill in Ledger before entering a new one.', r.id, r.purchase_order);
    }
  }, 'Ledger shares order-linked bills only. Receipt coverage is by order line.');

  check('R06', ['vendor_invoice', 'purchase_order'], flag => {
    for (const b of bills) {
      const refs = [...new Set(b.lines.map(l => l.purchase_order).filter(Boolean))];
      const missing = refs.filter(id => !orderMap.has(id));
      if (!refs.length || missing.length) flag('high', 'Bill lacks a known order',
        `${b.id} has ${!refs.length ? 'no order reference' : 'unknown order references ' + missing.join(', ')}.`,
        'Review the vendor bill and its order links in Ledger.', b.id, ...missing);
    }
  }, 'Only published bills are visible. Unlinked charges on a linked bill are allowed.');

  check('R07', ['purchase_order', 'vendor_invoice'], flag => {
    for (const [ref, entries] of billed) {
      const { purchase_order: id, po_line: number } = entries[0];
      const order = orderMap.get(id), line = lines.get(ref);
      if (!order) continue; // R06
      const issues = [];
      if (!line) issues.push('unknown line');
      else {
        const qty = sum(entries);
        if (!ordered.has(order.status)) issues.push('order is ' + order.status);
        if (entries.some(e => e.vendor !== order.vendor)) issues.push('vendor differs');
        if (qty > BigInt(Math.min(line.qty, line.received_qty)) + BigInt(limits.quantity_tolerance)) {
          issues.push(`${qty} billed, ${line.qty} ordered, ${line.received_qty} received`);
        }
        const prices = new Set(entries.map(e => e.price));
        for (const price of prices) {
          const delta = BigInt(Math.abs(price - line.price));
          if (delta > BigInt(limits.price_tolerance_minor_units) && delta * 100n > BigInt(line.price) * BigInt(limits.price_tolerance_percent)) {
            issues.push(`unit price ${usd(price)} vs ${usd(line.price)} ordered`);
          }
        }
      }
      if (issues.length) flag('high', 'Bill needs a three-way review',
        `${id} line ${number} • ${issues.join(', ')}.`,
        'Check delivery timing, credits and approved prices in Ledger and Purchasing.', id, ...entries.map(e => e.id));
    }
  }, 'Compares cumulative billed units to ordered and received units. Partial billing is allowed. Unit price must exceed both 1% and $5 variance to flag.');

  check('R08', ['payment', 'vendor_invoice'], flag => {
    const groups = new Map();
    for (const p of payments) if (['recorded', 'reconciled', 'void'].includes(p.status)) append(groups, p.vendor_invoice, p);
    for (const [id, group] of groups) {
      const b = billMap.get(id);
      const active = group.filter(p => p.status !== 'void');
      const amount = active.reduce((n, p) => n + BigInt(p.amount), 0n);
      if (active.length) {
        const reason = !b || !['approved', 'partially_paid', 'paid'].includes(b.status) ? 'no bill in a payable state'
          : amount > BigInt(b.total) ? 'recorded payments exceed the original total' : '';
        if (reason) {
          flag('high', 'Check recorded payments', `${id} • ${reason}.`,
            'Verify approval, matching, and any refunds in Ledger.', id, ...active.map(p => p.id));
          continue;
        }
      }
      // Ledger publishes gross allocations, but reduces the bill's paid field by refunds.
      // Older publishers can also expose the two batches separately during a reversal.
      if (Number.isSafeInteger(b?.paid) && (amount < BigInt(b.paid) ||
        (Number.isSafeInteger(b.credited) && amount > BigInt(b.paid) + BigInt(b.credited)))) {
        flag('medium', 'Refresh bill and payment history',
          `${id} • Recorded payments total ${usd(amount)}. The bill shows ${usd(b.paid)} paid` +
            (Number.isSafeInteger(b.credited) ? ` and ${usd(b.credited)} credited.` : '.'),
          'Refresh after Ledger finishes sharing. Check voids, credits and refunds in Ledger before paying again.',
          id, ...group.map(p => p.id));
      }
    }
  }, 'Compares bills with published payment records. Approval history, complete coverage and refunds are unconfirmed.');

  const catalogs = ['vendor', 'item', 'account'].filter(available);
  check('R09', [], catalogs.length ? flag => {
    for (const type of catalogs) {
      const catalog = byId(records[type] ?? []), seen = new Set();
      function inspect(id, source) {
        if (typeof id !== 'string' || !id || seen.has(id)) return;
        const entry = catalog.get(id);
        if (entry && entry.status !== 'inactive') return;
        seen.add(id);
        flag('medium', `${entry ? 'Inactive' : 'Unknown'} ${type}`, `${source} references ${id}.`,
          'Check the identifier and status in the owning module.', source, id);
      }
      for (const r of [...activeOrders, ...requirements, ...requests, ...bills, ...posted, ...paid,
        ...arrivals.filter(a => a.kind !== 'customer_return'), ...shipments.filter(s => s.kind !== 'sale')]) {
        if (['withdrawn', 'rejected', 'cancelled'].includes(r.status)) continue;
        inspect(r[type], r.id);
        if (Array.isArray(r.lines)) for (const l of r.lines) inspect(l?.[type], r.id);
      }
    }
  } : null, catalogs.length ? `Reference checks use published catalogs only • ${catalogs.join(', ')}.` : 'No verified reference catalogs.');

  check('R10', [], valid.length ? flag => {
    const ids = new Map(), items = byId(records.item ?? []);
    for (const [type, rows] of Object.entries(records)) for (const r of rows) {
      const owner = ownership.records[type].owner;
      if (ids.has(r.id) && ids.get(r.id) !== owner) flag('high', 'Identifier collision',
        `${r.id} appears in ${ids.get(r.id)} and ${owner}.`, 'Confirm identifiers in both modules.', r.id);
      ids.set(r.id, owner);
      for (const l of [r, ...(Array.isArray(r.lines) ? r.lines : [])]) {
        if (!l) continue;
        const base = items.get(l.item)?.base_unit;
        if (typeof l.currency === 'string' && l.currency && l.currency !== site.currency) flag('high', 'Currency differs', `${r.id} uses ${l.currency}, site uses ${site.currency}.`,
          'Verify the site and source currency.', r.id);
        if (base && typeof l.unit === 'string' && l.unit && base !== l.unit) flag('high', 'Unit differs', `${r.id} uses ${l.unit} for ${l.item}, expected ${base}.`,
          'Confirm the item base unit before comparing quantities.', r.id, l.item);
      }
    }
  } : null, 'Only visible identifiers, currencies and explicitly supplied item units are comparable.');

  const present = ownership.modules.filter(name => feeds[name]?.state !== 'missing' && feeds[name]);
  check('R11', [], present.length ? flag => {
    for (const name of present) if (!verified(name)) flag('high', 'Outbox failed verification',
      `${name} • ${feeds[name].issues.join(' · ')}`, 'Restore the original batch or manifest in the source module and refresh.');
  } : null, present.length < ownership.modules.length ? 'Only configured outboxes with a manifest can be verified.' : '');

  // Dated controls that somebody attested come first, then Ledger's own summary.
  function shared(name, missing) {
    if (books?.issue) return { note: 'Ledger’s summary of its books could not be used. ' + books.issue };
    const part = verified('ledger') ? books?.[name] : null;
    if (!part) return { note: missing };
    const age = days(today, part.as_of);
    if (age > booksDays || age < -1) return { note: `Ledger last checked its books on ${part.as_of}. Open Ledger, then refresh.` };
    return { part, note: `Ledger checked its books on ${part.as_of}.` };
  }
  const ap = evidence?.payables, inventory = evidence?.inventory;
  const owed = shared('payables', 'Ledger has not shared whether its unpaid bills add up. Choose Read orders in Ledger’s Settings, and check that Ledger is up to date.');
  check('R12', [], ap ? flag => {
    if (ap.ledger !== ap.source) flag('high', 'Payables control differs from unpaid bills',
      'The dated control totals disagree.', 'Reconcile the complete unpaid bill list to the payables account.');
  } : owed.part ? flag => {
    const gap = BigInt(owed.part.difference);
    if (gap) flag('high', 'Payables control differs from unpaid bills',
      `Accounts payable and the unpaid bills differ • It is ${usd(magnitude(gap))} ${gap > 0n ? 'more' : 'less'} than the bills add up to.`,
      'In Ledger, look for journal entries posted straight to accounts payable. Correct them with a reversing entry.');
  } : null, ap || owed.part ? '' : owed.note, ap ? '' : owed.note);
  const kept = shared('inventory', 'Ledger has not shared an inventory balance. It does so when exactly one inventory account is in use and Read orders is on.');
  const costs = new Map((records.item ?? []).map(i => [i.id, i.standard_cost]));
  const stock = (records.stock_balance ?? []).filter(b => b.status === 'active' && b.qty > 0);
  const uncosted = new Set(stock.filter(b => !costs.get(b.item)).map(b => b.item));
  const readable = available('stock_balance') && available('item');
  const valued = !inventory && kept.part && readable && !uncosted.size;
  // A gap inside the allowed difference raises nothing, but the note still says how big it is.
  const value = valued ? stock.reduce((n, b) => n + BigInt(b.qty) * BigInt(costs.get(b.item)), 0n) : 0n, balance = valued ? BigInt(kept.part.balance) : 0n;
  const gap = magnitude(value - balance), larger = value > magnitude(balance) ? value : magnitude(balance);
  const wide = gap > BigInt(limits.price_tolerance_minor_units) && gap * 100n > larger * BigInt(limits.price_tolerance_percent);
  const close = valued && gap && !wide ? `Stock and the books differ by ${usd(gap)}, which is inside the allowed difference. ` : '';
  check('R13', [], valued ? flag => {
    if (wide)
      flag('medium', 'Stock value differs from the books',
        `Stock and the inventory account differ • Purchasing’s stock is worth ${usd(value)} at its item costs. Ledger’s account ${kept.part.account} holds ${balance < 0n ? '-' : ''}${usd(magnitude(balance))}.`,
        'Look for receipts that are not billed yet and stock used but not yet written off in Ledger. Then compare the item costs with the bills.');
  } : inventory ? flag => {
    if (inventory.ledger !== inventory.source) flag('high', 'Inventory control differs from stock valuation',
      'The dated control totals disagree.', 'Reconcile Purchasing valuation to the inventory account for the same date.');
  } : null, inventory ? '' : !kept.part ? kept.note : !readable ? 'Needs verified item and stock balance data from Purchasing.'
    : uncosted.size ? `Not compared. ${uncosted.size} stocked ${uncosted.size === 1 ? 'item has' : 'items have'} no cost in Purchasing.`
    : close + 'Uses Purchasing’s item costs, not average or FIFO cost. Finished goods and quantities with part units are left out. ' + kept.note);
  const sole = new Set(valid.filter(e => e.record.sole_operator === true || e.record.sole_operator_mode === true).map(e => e.id));
  const pairs = [];
  const approvers = paid.map(p => typeof p.approved_by === 'string' && p.approved_by.trim() ? p :
    { ...p, approved_by: evidence?.approvers?.[p.id] }).filter(p => p.approved_by);
  if (['payment', 'vendor_invoice', 'purchase_order', 'requisition'].every(available)) {
    const requestMap = byId(requests);
    for (const p of approvers) {
      const b = billMap.get(p.vendor_invoice);
      for (const id of new Set(b?.lines.map(l => l.purchase_order).filter(Boolean))) {
        const request = requestMap.get(orderMap.get(id)?.requisition);
        if (typeof request?.requester === 'string' && request.requester.trim()) pairs.push({request, id, b, p});
      }
    }
  }
  const canCompare = pairs.length > 0;
  check('R14', [], sole.size || canCompare ? flag => {
    for (const id of sole) flag('medium', 'Sole-operator mode observed',
      `${id} has a revision marked as sole-operator work.`, 'Review the source history and independent approval evidence.', id);
    for (const {request, id, b, p} of pairs) {
      if (request.requester === p.approved_by) flag('high', 'Requester and approver IDs coincide',
        `${request.id} and ${p.id} share an actor identifier.`, 'Verify identities across modules and check the approval record.',
        request.id, id, b.id, p.id);
    }
  } : null, canCompare ? 'Identity matches require confirmation. Only explicit sole-operator flags are visible.'
    : paid.length && !approvers.length ? 'Published payments do not name an approver. Review payment approval in Ledger.'
    : 'No linked requester and payment approver IDs to compare. Only explicit sole-operator flags can establish use.');

  const linked = new Map(), receiptsById = byId(posted);
  for (const r of posted) if (r.arrival) append(linked, r.arrival, r);
  const inbound = arrivals.filter(a => a.status === 'recorded' && a.kind === 'purchase');
  for (const a of inbound) {
    const manual = receiptsById.get(a.receipt);
    if (manual && !manual.arrival) append(linked, a.id, manual);
  }
  check('R15', ['arrival', 'receipt'], flag => {
    for (const a of inbound) {
      const age = days(today, a.arrived_date);
      if (age > limits.arrival_without_receipt_days && !linked.has(a.id)) flag('medium', 'Arrival lacks a published receipt link',
        `${a.id} arrived ${age} days ago with no linked posted receipt.`,
        'Look for an existing receipt before posting the arrival in Purchasing.', a.id, a.purchase_order);
    }
  }, 'Manual matches may be local to Shipping. Review existing receipts before posting.');
  check('R16', ['arrival', 'receipt'], flag => {
    for (const a of inbound) {
      const matches = linked.get(a.id);
      if (!matches) continue;
      // A single item can be split across lots or bins. Never add different SKUs or orders.
      const totals = new Map();
      function add(document, side) {
        for (const l of document.lines) {
          const id = JSON.stringify([document.purchase_order, l.po_line, l.item]);
          if (!totals.has(id)) totals.set(id, {
            label: `${document.purchase_order} line ${l.po_line}${l.item ? ' (' + l.item + ')' : ''}`,
            dock: 0n, posted: 0n, damaged: 0n
          });
          totals.get(id)[side] += BigInt(l.qty);
          if (side === 'dock') totals.get(id).damaged += BigInt(l.damaged_qty ?? 0);
        }
      }
      add(a, 'dock');
      for (const r of matches) add(r, 'posted');
      const differences = [...totals.values()].filter(t => t.posted > t.dock || t.posted < t.dock - t.damaged);
      if (differences.length) flag('medium', 'Arrival and receipt differ',
        `${a.id} • ` + differences.map(t => `${t.label} • ${t.dock} arrived, ${t.posted} posted, ${t.damaged} damaged.`).join(' '),
        'Review damage, quantities and line links at the dock.', a.id, ...matches.map(r => r.id), a.purchase_order);
    }
  });
  const sentSales = shipments.filter(s => s.kind === 'sale' && ['shipped', 'delivered'].includes(s.status));
  const settled = shared('shipments', 'Ledger has not shared which shipments are invoiced. Choose Share customers and read shipments in Ledger’s Settings, and check that Ledger is up to date.');
  const billing = evidence?.invoiced ?? settled.part?.settled;
  const known = sentSales.filter(s => s.shipped_date && typeof billing?.[s.id] === 'boolean');
  // With Ledger's own answer, no shipments at all is a complete check.
  check('R17', [], known.length || (!evidence?.invoiced && settled.part && available('shipment') && !sentSales.length) ? flag => {
    for (const s of known) {
      if (!billing[s.id] && days(today, s.shipped_date) > limits.shipment_without_invoice_days)
        flag('high', 'Sale shipment has no invoice',
          evidence?.invoiced ? s.id + ' shipped on ' + s.shipped_date + '.'
            : `${s.id} shipped on ${s.shipped_date}. Ledger still has units on it to invoice.`,
          evidence?.invoiced ? 'Confirm the shipment and check Ledger before invoicing.'
            : 'In Ledger, open Invoices, then Shipments. Invoice what is left, or close the shipment with a reason.', s.id);
    }
  } : null, !billing ? settled.note : !available('shipment') ? 'Needs verified shipment data.' : !known.length && sentSales.length ? 'No invoice evidence for the shipped sales. Review billing in Ledger.'
    : known.length < sentSales.length ? 'Ledger has not answered for every shipment. Those that need checking there are left out.' : '',
    evidence?.invoiced ? '' : settled.note);
  const returns = reviewReturns(records, (_, type) => available(type));
  check('R18', ['shipment', 'demand_signal'], flag => {
    const groups = new Map(), signals = byId(demand);
    for (const s of shipments) if (s.kind !== 'vendor_return' && ['shipped', 'delivered'].includes(s.status)) {
      for (const l of s.lines) if (l.demand_signal && signals.get(l.demand_signal)?.item === l.item) {
        append(groups, l.demand_signal, { id: s.id, qty: l.qty });
      }
    }
    for (const [id, group] of groups) {
      const offset = returns.bySale.get(id);
      if (offset?.blocked) continue;
      const qty = sum(group) - (offset?.applied ?? 0n), signal = signals.get(id);
      const sold = signal.status === 'cancelled' ? 0 : signal.qty;
      if (qty > BigInt(sold)) flag('high', 'Shipment exceeds demand',
        `${id} calls for ${sold} of ${signal.item} and ${qty} shipped after acknowledged returns.`,
        'Review remaining demand before dispatching any more.', id, ...group.map(s => s.id), ...(offset?.ids ?? []));
    }
  }, 'Subtracts only matched returns counted by Desk. Sales with conflicting return links are withheld.');
  const departures = new Map();
  for (const event of valid) {
    if (event.type !== 'shipment' || !['shipped', 'delivered'].includes(event.record.status)) continue;
    if ((departures.get(event.id)?.rev ?? 0) < event.rev) departures.set(event.id, event);
  }
  check('OPS01', ['shipment'], flag => {
    for (const shipment of shipments) {
      const sent = departures.get(shipment.id);
      if (shipment.kind !== 'sale' || shipment.status !== 'cancelled' || sent?.record.kind !== 'sale') continue;
      const lines = sent.record.lines;
      const detail = lines.map(l => l.qty + ' × ' + l.item).join(', ');
      flag('high', 'Check billing for a cancelled shipment',
        `${shipment.id} was marked ${sent.record.status} for ${detail}, then cancelled. Customer invoice status is unknown.`,
        'Look up the shipment in Ledger. Check for an invoice and any credit or reversal before rebilling or shipping again.',
        shipment.id, ...lines.map(l => l.demand_signal));
    }
  }, 'Uses published shipment revisions only. This reminder remains after a billing correction because Ledger does not share customer invoices or credits.');
  check('OPS02', [], available('shipment') || available('arrival') ? flag => {
    for (const issue of returns.issues) flag('high', 'Review return links', issue.detail,
      'Verify the original line, cancellation status and quantity in Shipping, then refresh the affected source app.', ...issue.refs);
  } : null, 'Uses published lines and Desk acknowledgments. Inspect stock and credit decisions in the owning apps.');
  check('OPS03', ['arrival'], flag => {
    const recorded = new Map();
    for (const e of valid) {
      if (e.type !== 'arrival' || e.record.kind !== 'customer_return' || e.record.status !== 'recorded') continue;
      if ((recorded.get(e.id)?.rev ?? 0) < e.rev) recorded.set(e.id, e);
    }
    const sent = byId(shipments);
    for (const a of arrivals) {
      const original = recorded.get(a.id)?.record;
      if (a.status !== 'cancelled' || a.kind !== 'customer_return' || !original) continue;
      const source = sent.get(original.shipment);
      const signals = original.lines.map(l => l.demand_signal ?? source?.lines.find(s => s.line === l.po_line)?.demand_signal);
      flag('high', 'Check credits for a cancelled return',
        `${a.id} was recorded against ${original.shipment}, then cancelled. Customer credit status is unknown.`,
        'Check the original invoice and any credits in Ledger. Confirm the customer balance before further billing.',
        a.id, original.shipment, ...signals);
    }
  }, 'A cancellation in Shipping does not establish whether a customer credit was issued or reversed in Ledger.');
  const cancelledVendorLines = [];
  check('OPS04', ['shipment'], flag => {
    for (const s of shipments) {
      const original = departures.get(s.id)?.record;
      if (s.kind !== 'vendor_return' || s.status !== 'cancelled' || original?.kind !== 'vendor_return') continue;
      const orders = new Set();
      for (const l of original.lines) {
        orders.add(l.purchase_order);
        cancelledVendorLines.push({ id: s.id, po: l.purchase_order, poLine: l.po_line });
      }
      const detail = original.lines.map(l => l.qty + ' × ' + l.item).join(', ');
      flag('medium', 'Check stock for a cancelled vendor return',
        `${s.id} was marked ${original.status} for ${detail}, then cancelled. Stock and credit reversals are unconfirmed.`,
        'Check the return history in Purchasing before adjusting stock. Review any vendor credit in Ledger.',
        s.id, original.arrival, ...orders);
    }
  }, 'The reminder stays visible after a correction. Stock balances alone cannot confirm a reversal for a specific shipment.');
  const { rows: dispatch, issues } = planDispatch(records, (_, type) => available(type), findings, returns);
  check('OPS05', ['shipment', 'demand_signal'], flag => {
    for (const issue of issues) flag('high', 'Review packed goods before pickup', issue.detail,
      'Check the sale in Demand Desk and the pack in Shipping. Verify the destination and quantity before pickup.', ...issue.refs);
  }, 'Checks published sale status, item, stock source, customer ID and comparable quantities. Verify addresses and references in Shipping.');
  if (audit) findings.push(...audit.findings);
  return { checks, findings, returns, cancelledVendorLines, dispatch };
}
